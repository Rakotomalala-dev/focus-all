// Les images sont résolues par Metro (identifiant numérique) sur natif et par
// Vite (URL) sur le web ; `ImageSourcePropType` couvre les deux représentations.
declare module "*.png" {
  import type { ImageSourcePropType } from "react-native";

  const asset: ImageSourcePropType;

  export default asset;
}
