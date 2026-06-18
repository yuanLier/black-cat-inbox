type KbdProps = {
  children: string;
};

export function Kbd({ children }: KbdProps) {
  return <span className="kbd">{children}</span>;
}
