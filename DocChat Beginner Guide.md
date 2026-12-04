Project guide for a first-time MERN learner

# DocChat: ask questions to your company's documents

A company uploads its PDFs. Employees ask questions in plain language. The app answers from those files only, and shows which file and page the answer came from. This guide explains every moving part with pictures, assuming you have not used MongoDB or Express yet.

- [1. Big picture](#big-picture)
- [2. MERN in plain words](#mern)
- [3. One request, step by step](#request)
- [4. Upload flow](#upload)
- [5. Question flow](#ask)
- [6. Keeping companies apart](#tenants)
- [7. Database design](#data)
- [8. Folder layout](#folders)
- [9. Learning roadmap](#roadmap)
- [10. Word list](#words)

1 of 10

## The big picture

Seven pieces work together. Do not try to memorize them now. Come back to this picture whenever a later section feels confusing.

Solid arrows: instant steps while the user waits. Dashed arrows: results saved later by the worker, and the answer step.

**Why a worker and a queue?** Reading a 200-page PDF and turning it into searchable pieces takes time. If Express did that while the user waited, the page would freeze. Instead Express writes a note on the to-do list and replies "got it". The worker picks the note up and does the slow job in the background.

2 of 10

## MERN in plain words

MERN is four tools that all use JavaScript. Think of a restaurant.

M · MongoDB

### The pantry

Stores everything permanently: users, companies, document records, chat history. It keeps data as JSON-like objects called *documents*, so you do not design tables first.

E · Express

### The kitchen manager

A small library on top of Node. You write functions that run when a request arrives at an address like `POST /api/chat`. It checks the rules, fetches data, and sends back a reply.

R · React

### The dining room

The pages the user clicks: login form, upload button, chat window. It never touches the database directly. It only asks Express.

N · Node.js

### The building

Lets JavaScript run on a server instead of only inside a browser. Express and your worker both run on Node.

**Golden rule:** the browser never talks to MongoDB, S3, or the AI service. It only talks to your Express API. This keeps passwords, API keys, and other companies' data safe.

3 of 10

## One request, step by step

Before the fancy AI parts, understand how any Express request works. This pattern repeats in every feature you will build. Here is what happens when a logged-in user sends a chat message.

Steps 2 and 3 are called middleware. They run before your real code and can reject a request early.

In code, that whole picture is surprisingly small. This is the Express version of steps 2 to 5:

```
// routes/chat.js  (Express)
router.post("/api/chat",
  requireLogin,        // step 2: who are you?
  requireOrgMember,    // step 3: are you in this company?
  async (req, res) => {          // step 4: the real work
    const { question } = req.body;
    const result = await answerQuestion(req.user.orgId, question);
    res.json(result);              // step 5: send JSON back
  }
);
```

4 of 10

## Upload flow: from PDF to searchable pieces

A computer cannot "search by meaning" inside a PDF directly. So the worker converts each file into small pieces of text, and turns each piece into a list of numbers that captures its meaning. Searching then becomes finding the pieces whose numbers are closest to the question's numbers.

The user sees "processing..." after step 3 and "ready" once step 7 finishes. Updating that status in the UI is a good first real-time feature.

### Why chunks overlap

A sentence cut in half loses its meaning. Overlapping the pieces by a few sentences means an idea at a boundary still appears whole in at least one chunk.

Each saved chunk also remembers its file and page number. That is how the final answer can say "Employee Handbook, page 14".

5 of 10

## Question flow: how an answer is made

This technique is called **RAG**, short for retrieval-augmented generation. The AI does not memorize your documents. Each time, you find the most relevant chunks first, then hand them to the AI together with the question and tell it to answer only from them.

Teal = your React app. Violet = the AI service. Amber = database search. Step 3's company filter is the most important security line in the project.

**Why "not found" matters.** If retrieval finds nothing relevant, a language model may still invent a confident answer. Checking closeness in step 4 and telling the AI to refuse when unsure is what separates a demo from a trustworthy product.

6 of 10

## Keeping companies apart (multi-tenancy)

"Multi-tenant" means many companies share one app and one database, but each can only see its own data. The simplest way: every chunk stores an `orgId`, and every search includes a filter on it.

| chunk text | file | orgId |
| --- | --- | --- |
| Contractors receive 5 sick days per year… | HR-Policy.pdf | acme |
| Refunds on annual plans are allowed within… | Support-Guide.pdf | acme |
| Salary bands for engineers range from… | Pay-Grades.pdf | globex |
| The VPN must be enabled before accessing… | IT-Setup.pdf | globex |
| Notice period for resignation is 30 days… | Contract.pdf | acme |

When a user from acme asks a question, the search only looks at rows where `orgId = "acme"`. Rows marked globex do not exist as far as that search is concerned.

```
// Where the filter lives: the server decides the orgId, never the browser
const orgId = req.user.orgId;      // taken from the verified login token
const chunks = await Chunk.aggregate([
  { $vectorSearch: {
      index: "chunk_vectors",
      path: "embedding",
      queryVector: questionVector,
      numCandidates: 100,
      limit: 5,
      filter: { orgId }            // the line that keeps companies apart
  }}
]);
```

**Never trust the browser for this.** If the React app sent `orgId` in the request body, a curious user could change it and read another company's files. Always read it from the verified token on the server.

7 of 10

## Database design (MongoDB collections)

In MongoDB, a **collection** is like a table, and each item in it is a **document**, a JSON-like object. You will use the library **Mongoose** to define what each document must look like.

An arrow means "points to many of". Memberships exist so one person can belong to several companies with a different role in each.

What one saved document looks like in MongoDB:

```
{
  "_id": "66f1a2...",
  "orgId": "acme",
  "title": "HR-Policy.pdf",
  "storageKey": "acme/2026/hr-policy.pdf",
  "status": "ready",        // uploaded | processing | ready | failed
  "pageCount": 24,
  "createdAt": "2026-11-17T09:12:00Z"
}
```

And the matching Mongoose definition, which tells your code what a document must contain:

```
// models/Document.js
const documentSchema = new Schema({
  orgId:      { type: String, required: true, index: true },
  title:      { type: String, required: true },
  storageKey: { type: String, required: true },
  status:     { type: String, enum: ["uploaded", "processing", "ready", "failed"],
                default: "uploaded" },
  pageCount:  Number,
}, { timestamps: true });
```

8 of 10

## Folder layout

Keep three separate programs in one repository. The worker is a separate program because it must keep running even when the API restarts.

```
docchat/
├── client/                React app
│   └── src/
│       ├── pages/         Login, Documents, Chat
│       ├── components/    UploadBox, MessageList, SourceLink
│       └── api/           functions that call Express
├── server/                Express API
│   └── src/
│       ├── routes/        auth, documents, chat
│       ├── middleware/    requireLogin, requireOrgMember
│       ├── models/        User, Org, Document, Chunk, Message
│       ├── services/      storage, embeddings, retrieval, llm
│       └── index.js
├── worker/                background job processor
│   └── src/
│       ├── jobs/          processDocument.js
│       └── index.js
├── docker-compose.yml     runs MongoDB + Redis locally
└── README.md
```

**Routes, models, services:** a route says "when this address is called, do this". A model describes the shape of stored data. A service holds reusable logic such as "turn text into embeddings". Keeping them apart stops files from becoming one giant tangle.

9 of 10

## Learning roadmap: what to learn, then build

Since MongoDB and Express are new, do not start with AI. Build a plain working app first, then add each layer. Every stage ends with something you can run and show.

1. **Node and Express basics** Modules, async/await, `npm`, routes, JSON, middleware. *Build: an API with GET and POST routes that stores notes in an array.*
2. **MongoDB and Mongoose** Collections, documents, schemas, find/insert/update/delete, indexes. *Build: replace the array with a real database.*
3. **Authentication** Password hashing (bcrypt), JWT tokens, login middleware, roles. *Build: register, login, and a protected route.*
4. **React front end** Components, state, forms, calling your API, routing. *Build: login page, organization page, documents list.*
5. **Organizations and roles** Memberships, invitations, the `orgId` filter on every query. *Build: two test companies that cannot see each other's data. Write a test that proves it.*
6. **File upload and background jobs** Multer, S3 signed URLs, Redis, BullMQ, job status. *Build: upload a PDF, watch status change from uploaded to ready.*
7. **Chunks, embeddings, and search** PDF text extraction, chunking, embedding API, Atlas Vector Search. *Build: a search box that returns the best matching chunks, no AI answer yet.*
8. **Answers with citations** Prompt design, streaming, "not found" behavior, source links. *Build: the chat page. Then write 20 test questions with known source pages and measure how often the right page is retrieved.*
9. **Polish and deploy** Rate limits, usage tracking, Docker, deployment, README with screenshots. *Build: a live link and a short demo video of the UI.*

**Tip for stage 8:** the 20-question test set is what turns this from a tutorial into a portfolio project. Report one number, such as "the correct page appears in the top 5 results 85% of the time", and show what you changed to improve it.

10 of 10

## Word list

API

The set of addresses your server answers, such as `POST /api/chat`.

Middleware

A function that runs before your main code and can reject the request, such as a login check.

JWT

A signed token the server gives you at login. You send it back with each request to prove who you are.

Mongoose

A library that lets you describe MongoDB documents as JavaScript models.

Collection

A group of similar MongoDB documents, like a table.

Queue

A list of jobs waiting to be done in the background.

Worker

A program that takes jobs from the queue and runs them.

Chunk

A small piece of a document, about a few paragraphs.

Embedding

A list of numbers that represents the meaning of a piece of text. Similar meanings give nearby numbers.

Vector search

Finding the stored embeddings closest to the question's embedding.

RAG

Retrieve relevant chunks first, then have the AI answer using only them.

Multi-tenant

One app serving many companies, each isolated from the others.

Streaming

Sending the answer piece by piece as it is generated, so the user sees words appear instead of waiting.

Citation

A link from an answer back to the file and page it came from.