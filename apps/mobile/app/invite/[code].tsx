import { useLocalSearchParams } from "expo-router";
import { JoinScreen } from "../../src/features/collaboration";

// RF-80 : lien d'invitation. Le code arrive dans le chemin et reste modifiable.
export default function InviteRoute() {
  const { code } = useLocalSearchParams<{ code?: string }>();

  return <JoinScreen initialCode={typeof code === "string" ? code : undefined} />;
}
