type PetBubbleProps = {
  message: string | null;
};

export function PetBubble({ message }: PetBubbleProps) {
  if (!message) return null;
  const displayMessage = Array.from(message).slice(0, 10).join("");
  return <div className="bubble" title={message}>{displayMessage}</div>;
}
