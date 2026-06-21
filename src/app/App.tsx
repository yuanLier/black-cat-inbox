import { MainInboxApp } from "./MainInboxApp";
import { PetActionApp } from "./PetActionApp";
import { PetDesktopApp } from "./PetDesktopApp";

export default function App() {
  const searchParams = new URLSearchParams(window.location.search);
  const windowMode = searchParams.get("window");

  if (windowMode === "pet") {
    return <PetDesktopApp />;
  }
  if (windowMode === "pet-action") {
    const mode = searchParams.get("mode") === "search" ? "search" : "capture";
    return <PetActionApp mode={mode} />;
  }

  return <MainInboxApp />;
}
