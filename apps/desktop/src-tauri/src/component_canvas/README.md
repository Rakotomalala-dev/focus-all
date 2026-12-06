# Component Canvas

Canvas interactif pour explorer les composants UI du projet Focus.

## Installation

```bash
# Installer les dépendances
pnpm install @tauri-apps/api @react-three/fiber @react-three/drei three

# Lancer le serveur de développement
pnpm tauri dev
```

## Usage

Le canvas est accessible via le menu principal sous "Composants" ou via le raccourci `Ctrl+K`.

## Composants affichés

Le canvas présente les composants suivants:

- **AppText**: Textes avec différents tons (display, title, body, muted)
- **Card**: Cartes avec bordures et ombres
- **Screen**: Conteneurs d'écran pour tests de mise en page

## Interactions

- **Pan**: Glisser avec la souris ou trackpad
- **Zoom**: Molette souris, pinch sur trackpad, touches +/- 
- **Reset**: Bouton de reset pour revenir à la vue par défaut
- **Navigation**: Flèches directionnelles pour le déplacement

## Persistance

L'état de la caméra est sauvegardé dans le stockage local du navigateur pour être restauré à la prochaine ouverture.
