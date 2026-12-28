import {
  siClaude,
  siDiscord,
  siGooglegemini,
  siInstagram,
  siMessenger,
  siNetflix,
  siOpenai,
  siReddit,
  siSnapchat,
  siSpotify,
  siTelegram,
  siTiktok,
  siWhatsapp,
  siX,
  siYoutube,
} from "simple-icons";
import type { Source } from "./model";
type Platform = {
  path: string;
  /** Null follows the text color, for marks that are black or white. */
  color: string | null;
  file: string;
  /** Export steps, English then French. */
  guide: [string, string];
};
export const platforms: Record<Source, Platform> = {
  Discord: {
    path: siDiscord.path,
    color: "#5865f2",
    file: "package.zip",
    guide: [
      "User Settings → Data & Privacy → Request your data. Include Messages. Download the ZIP from the email.",
      "Paramètres utilisateur → Données et confidentialité → Demander vos données. Incluez les messages. Téléchargez le ZIP reçu par e-mail.",
    ],
  },
  WhatsApp: {
    path: siWhatsapp.path,
    color: "#1faf55",
    file: "WhatsApp Chat - ….zip / .txt",
    guide: [
      "Open a chat → menu → Export chat → Without media. Send the file to this computer. Repeat for each chat you want.",
      "Ouvrez une discussion → menu → Exporter la discussion → Sans médias. Envoyez le fichier sur cet ordinateur. Recommencez pour chaque discussion voulue.",
    ],
  },
  Instagram: {
    path: siInstagram.path,
    color: "#e4306b",
    file: "instagram-….zip",
    guide: [
      "Accounts Center → Your information and permissions → Export your information. Select Messages, all time and the JSON format.",
      "Espace Comptes → Vos informations et autorisations → Exporter vos informations. Choisissez Messages, depuis le début et le format JSON.",
    ],
  },
  Messenger: {
    path: siMessenger.path,
    color: "#0a8df5",
    file: "facebook-….zip",
    guide: [
      "Accounts Center → Your information and permissions → Export your information → Facebook. Select Messages, all time and JSON. End-to-end encrypted chats are exported separately by Messenger.",
      "Espace Comptes → Vos informations et autorisations → Exporter vos informations → Facebook. Choisissez Messages, depuis le début et JSON. Messenger exporte à part les discussions chiffrées de bout en bout.",
    ],
  },
  Telegram: {
    path: siTelegram.path,
    color: "#2499d6",
    file: "result.json",
    guide: [
      "Telegram Desktop → Settings → Advanced → Export Telegram data. Choose Machine-readable JSON, then import result.json.",
      "Telegram Desktop → Paramètres → Avancé → Exporter les données Telegram. Choisissez le format JSON, puis importez result.json.",
    ],
  },
  Snapchat: {
    path: siSnapchat.path,
    color: "#d9a900",
    file: "mydata~….zip",
    guide: [
      "Settings → My Data. Turn on Export JSON files, then include Chat History. Only saved chats are exported.",
      "Paramètres → Mes données. Activez l’export des fichiers JSON puis incluez l’historique des chats. Seuls les chats enregistrés sont exportés.",
    ],
  },
  ChatGPT: {
    path: siOpenai.path,
    color: null,
    file: "conversations.json",
    guide: [
      "Settings → Data Controls → Export Data. Confirm, then download the ZIP from your email.",
      "Paramètres → Gestion des données → Exporter les données. Confirmez puis téléchargez le ZIP reçu par e-mail.",
    ],
  },
  Claude: {
    path: siClaude.path,
    color: "#d97757",
    file: "conversations.json",
    guide: [
      "Settings → Privacy → Export data, on the web or in the desktop app. Download the ZIP from your email.",
      "Paramètres → Confidentialité → Exporter les données, sur le web ou l’application de bureau. Téléchargez le ZIP reçu par e-mail.",
    ],
  },
  Gemini: {
    path: siGooglegemini.path,
    color: "#6f83e8",
    file: "MyActivity.json",
    guide: [
      "Google Takeout → deselect all → My Activity. Choose JSON as the activity format and only Gemini Apps.",
      "Google Takeout → tout désélectionner → Mon activité. Choisissez le format JSON et uniquement Applications Gemini.",
    ],
  },
  Spotify: {
    path: siSpotify.path,
    color: "#17a74d",
    file: "my_spotify_data.zip",
    guide: [
      "Account → Privacy settings → Download your data. Select Account data or Extended streaming history and confirm by email.",
      "Compte → Paramètres de confidentialité → Télécharger vos données. Choisissez les données du compte ou l’historique d’écoute étendu et confirmez par e-mail.",
    ],
  },
  YouTube: {
    path: siYoutube.path,
    color: "#f0202d",
    file: "watch-history.json",
    guide: [
      "Google Takeout → deselect all → YouTube. In Multiple formats, set History to JSON, then keep only History.",
      "Google Takeout → tout désélectionner → YouTube. Dans Plusieurs formats, choisissez JSON pour l’historique, puis gardez uniquement Historique.",
    ],
  },
  Netflix: {
    path: siNetflix.path,
    color: "#d90914",
    file: "ViewingActivity.csv",
    guide: [
      "Account → Security → Personal info access → Request your data. The short list from Viewing activity has no times and is not supported.",
      "Compte → Sécurité → Accès aux informations personnelles → Demander vos données. La liste courte de l’historique n’a pas d’horaires et n’est pas prise en charge.",
    ],
  },
  TikTok: {
    path: siTiktok.path,
    color: null,
    file: "user_data_tiktok.json",
    guide: [
      "Settings → Account → Download your data. Select JSON or TXT, request the file, then come back to the Download tab.",
      "Paramètres → Compte → Télécharger tes données. Choisissez JSON ou TXT, demandez le fichier puis revenez dans l’onglet Télécharger.",
    ],
  },
  Reddit: {
    path: siReddit.path,
    color: "#f04a0a",
    file: "export_….zip",
    guide: [
      "Open reddit.com/settings/data-request and request a copy. The ZIP arrives by private message.",
      "Ouvrez reddit.com/settings/data-request et demandez une copie. Le ZIP arrive par message privé.",
    ],
  },
  X: {
    path: siX.path,
    color: null,
    file: "twitter-….zip",
    guide: [
      "Settings → Your account → Download an archive of your data. Large archives with photos can exceed the limits: import tweets.js and direct-messages.js from the data folder instead.",
      "Paramètres → Votre compte → Télécharger une archive de vos données. Une grosse archive avec photos peut dépasser les limites : importez alors tweets.js et direct-messages.js depuis le dossier data.",
    ],
  },
};
