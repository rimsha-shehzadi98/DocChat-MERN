// client/src/pages/Chat.jsx -- placeholder until stage 8 (answers with citations)

import { useOrg } from "../OrgContext";
import EmptyState from "../components/EmptyState";
import { ChatIcon } from "../components/Icons";

export default function Chat() {
  const { activeOrg } = useOrg();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Chat</h1>
          <p className="muted">Ask questions. Answers come only from {activeOrg?.name}&apos;s documents.</p>
        </div>
      </div>

      <div className="card chat-card">
        <EmptyState icon={<ChatIcon size={30} />} title="Chat is coming soon">
          Once documents are uploaded and searchable, you will ask questions here and see which file and page each
          answer came from.
        </EmptyState>
        <form className="chat-input" onSubmit={(e) => e.preventDefault()}>
          <input placeholder="Ask a question about your documents..." disabled />
          <button className="btn btn-primary" disabled>
            Send
          </button>
        </form>
      </div>
    </>
  );
}
