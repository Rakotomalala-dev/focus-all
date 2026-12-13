import { Redirect, useLocalSearchParams } from "expo-router";
import { AuthScreen, inviteCodeFromParam, useSession } from "../src/features/auth";

// Route = transport uniquement : l'écran gère le formulaire, la redirection
// dépend de la session restaurée. `next` porte le code d'une invitation ouverte
// sans session : une fois connectée, la personne revient sur `/invite/:code`.
export default function LoginRoute() {
  const { status } = useSession();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const inviteCode = inviteCodeFromParam(next);

  if (status === "signedIn") {
    if (inviteCode === null) {
      return <Redirect href="/" />;
    }
    return <Redirect href={{ pathname: "/invite/[code]", params: { code: inviteCode } }} />;
  }

  return <AuthScreen />;
}
