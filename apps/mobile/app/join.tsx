import { useLocalSearchParams } from "expo-router";
import { JoinScreen } from "../src/features/collaboration";

// RF-80 : page d'acceptation d'une invitation. `?code=` préremplit le champ.
export default function JoinRoute() {
  const { code } = useLocalSearchParams<{ code?: string }>();

  return <JoinScreen initialCode={typeof code === "string" ? code : undefined} />;
}
