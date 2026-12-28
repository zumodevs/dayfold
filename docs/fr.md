# Dayfold en français

**Votre vie numérique vous appartient.** Réunissez 15 applis sur votre ordinateur, retrouvez un message, repérez les secrets oubliés et récupérez le tout en CSV, sans compte Dayfold, publicité, télémétrie ou abonnement.

<a href="https://github.com/zumodevs/dayfold/releases/latest/download/Dayfold-Setup.exe"><img src="download-fr.png" height="92" alt="Télécharger Dayfold pour Windows"></a>

**Cliquez sur le bouton bleu, ouvrez le fichier téléchargé, et c’est prêt.** Aucun compte GitHub nécessaire.

[Voir le trailer avec le son](trailer/dayfold-trailer-fr.mp4)

![Aperçu de la démonstration en français](screenshots/overview-fr.png)

## Installer sous Windows

**Aucun domaine, serveur ou compte GitHub n’est nécessaire pour utiliser Dayfold.** Les exports et le coffre restent sur votre ordinateur.

[**Téléchargez Dayfold-Setup.exe**](https://github.com/zumodevs/dayfold/releases/latest/download/Dayfold-Setup.exe), puis ouvrez-le depuis votre dossier Téléchargements.

Lancez le setup puis ouvrez Dayfold depuis le menu Démarrer. L’installation se fait pour votre session, sans droits administrateur. Windows 10 ou 11 et WebView2 sont requis. Le coffre reste dans votre profil Windows lors d’une mise à jour.

Dayfold est le nouveau nom d’OwnHistory. L’identifiant interne et le dossier du coffre restent identiques. Fermez l’ancienne version avant d’ouvrir Dayfold. Les deux noms peuvent apparaître dans les applications installées de Windows.

La version 0.4.2 cible Windows x64. L’installateur est **non signé**. Vérifiez sa provenance et comparez la sortie de la commande suivante au fichier SHA256SUMS.txt de la même distribution. Un condensat fourni avec l’exécutable permet de contrôler l’intégrité du fichier. Il ne prouve pas l’identité de l’éditeur.

```powershell
Get-FileHash -Algorithm SHA256 .\Dayfold-Setup.exe
```

Ouvrez l’installateur si vous en connaissez la provenance. WebView2 est requis. Son installation peut nécessiter un téléchargement Microsoft. La compilation depuis les sources est décrite dans le [guide d’installation](install.md).

## Démarrer

1. Ouvrez la démonstration pour explorer les données fictives ou sélectionnez **Commencer**. Vous pouvez choisir la langue en haut à droite.
2. Créez votre coffre avec une phrase secrète unique d’au moins 12 caractères. Conservez-la en lieu sûr. Aucune réinitialisation n’est possible.
3. Demandez votre export sur chaque plateforme. Pour Discord, choisissez les messages dans **Données et confidentialité**. Pour ChatGPT, utilisez **Gestion des données → Exporter**. Pour Spotify, demandez les données du compte ou l’historique d’écoute étendu dans les paramètres de confidentialité.
4. Une fois le fichier reçu, ouvrez **Importer** ou utilisez **Ctrl I**, puis **Analyser cet ordinateur**. Dayfold reconnaît les exports et vous confirmez lesquels importer. Vous pouvez aussi choisir ou déposer un ZIP intact. L’analyse se déroule localement. Un échec ou une annulation annule toutes les écritures de cet import.
5. Utilisez **Ctrl K** pour retrouver un mot, une date, un nom ou un lien. La recherche native fonctionne par débuts de mots. Les filtres de dates sont inclusifs. Cliquez sur un résultat pour afficher le contexte archivé. **Ctrl L** verrouille le coffre.

## À quoi ça sert

- **Tout retrouver.** Ctrl K cherche dans toutes les applis importées, hors ligne.
- **Personnes.** Les discussions privées portant le même nom sont réunies. **Perdus de vue** montre qui ne vous écrit plus.
- **Données sensibles.** Dayfold liste les messages qui ressemblent à un mot de passe, une carte, un IBAN ou une clé d’accès. Supprimez-les ensuite sur la plateforme d’origine.
- **Exporter en CSV.** Dans Recherche, enregistrez n’importe quel résultat. Ce fichier n’est pas chiffré.

Applis compatibles : Discord, WhatsApp, Instagram, Messenger, Telegram, Snapchat, ChatGPT, Claude, Gemini, Spotify, YouTube, Netflix, TikTok, Reddit et X. Les 12 connecteurs ajoutés en 0.3.0 ont été testés sur des fichiers inventés, pas encore sur de vrais exports.

## Comprendre les résultats

Une activité correspond à un message ou à une écoute importée. Les dates sont en UTC. Les mois sans événement dans l’archive comptent pour zéro dans les graphiques. Les valeurs sans données sont masquées. Les comparaisons portent sur des années civiles dont la couverture peut différer.

Discord fournit les messages que vous avez envoyés. Les contacts dépendent des noms disponibles. Les salons sans identifiant sont exclus du nombre de conversations. ChatGPT inclut les messages utilisateur et assistant horodatés, y compris les variantes d’une discussion, dans l’ordre chronologique. Les pièces jointes restent des noms ou des références. Les écoutes Spotify courtes sont comprises. N’importez de préférence qu’un seul type d’historique Spotify pour une même période, car les horodatages peuvent différer.

Dans **Digital Wrapped**, activez les chiffres à afficher. Seule la carte est enregistrée en PNG. Aucun nom ou message ne figure dans l’image. Vous décidez ensuite de la partager ou non.

## Protéger vos données

**Confidentialité** indique le chemin du coffre, les sources importées et les actions de suppression. La détection facultative parcourt Téléchargements, Bureau et Documents, et un dossier de plus si vous le voulez. Elle ouvre le début des fichiers qui peuvent être un export et n’importe rien sans votre accord. Vous pouvez l’arrêter au même endroit. Aucun jeton ni accès à un compte n’est demandé.

Fermez l’application avant de copier la base pour une sauvegarde. Gardez aussi les exports originaux en lieu sûr. Supprimer le coffre ne supprime ni les ZIP ni les PNG, ni les copies de sauvegarde. La suppression physique de toute trace sur le disque ne peut pas être garantie. L’application n’a pas fait l’objet d’un audit indépendant.

## Limites de cette version

Archives ZIP classiques, sans chiffrement, de 2 Gio au maximum, 25 000 entrées et 512 Mio par fichier. Les anciens CSV sont limités à 64 Mio et chaque objet JSON principal à 12 Mio. Les formats réels peuvent évoluer. Les tests sont effectués sur des données fictives. Les compilations macOS et Linux restent expérimentales. Les guides [formats](connectors.md) et [sécurité](../SECURITY.md) détaillent ces limites.

Pour lancer la démo web depuis les sources, installez Node 24 et exécutez `npm ci`, puis `npm run dev`. Aucun import personnel n’est possible dans la version web.
