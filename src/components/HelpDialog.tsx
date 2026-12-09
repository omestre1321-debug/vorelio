import { CircleHelp } from "lucide-react";
import { Modal } from "./ui/Modal";
import { uiCopy } from "../copy";

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal label={uiCopy.help.title} onClose={onClose} wide>
      <header className="help-dialog__header">
        <span className="help-dialog__icon"><CircleHelp size={19} /></span>
        <div>
          <h2>{uiCopy.help.title}</h2>
          <p>{uiCopy.help.description}</p>
        </div>
      </header>
      <div className="help-dialog__topics">
        {uiCopy.help.topics.map((topic) => (
          <article key={topic.title}>
            <h3>{topic.title}</h3>
            <p>{topic.text}</p>
          </article>
        ))}
      </div>
    </Modal>
  );
}
