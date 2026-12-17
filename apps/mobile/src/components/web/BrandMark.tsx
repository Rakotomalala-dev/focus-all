import { Image } from "react-native";
import Logo from "../../../assets/images/logo.png";

// Marque de l'application : le fichier Logo.png partagé.
export function BrandMark({ size = 38 }: { readonly size?: number }) {
  return (
    <Image
      source={Logo}
      accessibilityLabel="Focus"
      style={{ width: size, height: size }}
      resizeMode="contain"
    />
  );
}
