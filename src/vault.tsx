import { useState, type CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  Database,
  FolderOpen,
  Languages,
  LockKeyhole,
  ShieldCheck,
  Trash2,
  WifiOff,
} from "lucide-react";
import { sources, type Summary } from "./model";
import { Fold, WindowControls } from "./chrome";
import { Brand, errorText, Logo, Modal, Spin, useText, type Lang } from "./ui";
export type Folder = string | null;
export function Language({ set }: { set: (l: Lang) => void }) {
  const { lang, t } = useText();
  return (
    <label className="lang">
      <Languages size={17} />
      <select
        aria-label={t("Language", "Langue")}
        value={lang}
        onChange={(e) => set(e.target.value as Lang)}
      >
        <option value="en">English</option>
        <option value="fr">Français</option>
      </select>
    </label>
  );
}
export function Welcome({
  exists,
  start,
  language,
}: {
  exists: boolean;
  start: (demo: boolean, fresh?: boolean) => void;
  language: (l: Lang) => void;
}) {
  const { t } = useText(),
    [step, next] = useState(exists ? 2 : 0),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const titles = [
    t(
      "Your digital life belongs to you.",
      "Votre vie numérique vous appartient.",
    ),
    t("Private from the start", "La confidentialité dès le départ"),
    exists
      ? t("Unlock your vault", "Déverrouillez votre coffre")
      : t("Create your local vault", "Créez votre coffre local"),
  ];
  return (
    <main className="welcome">
      <header data-tauri-drag-region="deep">
        <Logo />
        <div className="fill" />
        <Language set={language} />
        <WindowControls />
      </header>
      <Fold open={busy ? 1 : (2 - step) / 2} busy={busy} />
      <section className="step" key={step}>
        {!exists && step > 0 && (
          <button className="textBtn" onClick={() => next(step - 1)}>
            <ChevronLeft size={15} />
            {t("Back", "Retour")}
          </button>
        )}
        {step === 0 ? (
          <div className="trio">
            {sources.map((p, i) => (
              <span
                className="rise"
                style={{ "--i": i } as CSSProperties}
                key={p}
              >
                <Brand source={p} />
              </span>
            ))}
          </div>
        ) : (
          !exists && (
            <div className="steps" aria-hidden>
              {[1, 2].map((i) => (
                <i key={i} data-on={i <= step} />
              ))}
            </div>
          )
        )}
        <h1>{titles[step]}</h1>
        {step === 0 && (
          <p>
            {t(
              "Bring 15 apps into one private archive on this computer. Find any message, see who matters and spot the secrets you left behind.",
              "Réunissez 15 applis dans une archive privée sur cet ordinateur. Retrouvez un message, vos proches et les secrets que vous avez laissés traîner.",
            )}
          </p>
        )}
        {step === 1 && (
          <div className="promises">
            <div>
              <Database />
              {t(
                "Encrypted storage on this device",
                "Stockage chiffré sur cet appareil",
              )}
            </div>
            <div>
              <WifiOff />
              {t(
                "No account, tracking or cloud sync",
                "Sans compte, suivi ou synchronisation cloud",
              )}
            </div>
            <div>
              <ShieldCheck />
              {t(
                "You decide what to import and delete",
                "Vous décidez quoi importer et supprimer",
              )}
            </div>
          </div>
        )}
        {step < 2 ? (
          <button className="primary" onClick={() => next(step + 1)}>
            {step === 0
              ? t("Get started", "Commencer")
              : t("Continue", "Continuer")}
            <ArrowRight size={17} />
          </button>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                fields = new FormData(form),
                key = String(fields.get("key"));
              if (Array.from(key).length < 12) {
                fail(
                  t(
                    "Use at least 12 characters.",
                    "Utilisez au moins 12 caractères.",
                  ),
                );
                return;
              }
              if (!exists && fields.get("repeat") !== key) {
                fail(
                  t(
                    "Passphrases do not match.",
                    "Les phrases ne correspondent pas.",
                  ),
                );
                return;
              }
              wait(true);
              fail("");
              try {
                await invoke("unlock", { key });
                form.reset();
                start(false, !exists);
              } catch (e) {
                fail(errorText(e, t));
              } finally {
                wait(false);
              }
            }}
          >
            <p>
              {exists
                ? t(
                    "Enter the local passphrase to access your history.",
                    "Saisissez la phrase locale pour accéder à votre historique.",
                  )
                : t(
                    "Use at least 12 characters. Keep it safe. A forgotten passphrase cannot be recovered.",
                    "Au moins 12 caractères. Conservez votre phrase en lieu sûr. Si vous la perdez, elle est irrécupérable.",
                  )}
            </p>
            <input
              required
              autoFocus
              type="password"
              autoComplete="off"
              name="key"
              minLength={12}
              maxLength={240}
              placeholder={t("Passphrase", "Phrase secrète")}
            />
            {!exists && (
              <input
                required
                type="password"
                name="repeat"
                autoComplete="off"
                minLength={12}
                maxLength={240}
                placeholder={t("Repeat passphrase", "Confirmez la phrase")}
              />
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy} aria-busy={busy}>
              {busy ? <Spin /> : <LockKeyhole size={17} />}
              {busy
                ? t("Opening…", "Ouverture…")
                : exists
                  ? t("Unlock", "Déverrouiller")
                  : t("Create vault", "Créer le coffre")}
            </button>
          </form>
        )}
        {(step === 0 || exists) && (
          <button
            disabled={busy}
            className="outline"
            onClick={() => start(true)}
          >
            {t(
              "Explore with fictional data",
              "Explorer avec des données fictives",
            )}
          </button>
        )}
      </section>
    </main>
  );
}
export function Privacy({
  demo,
  location,
  all,
  leave,
  refresh,
  folder,
  change,
  auto,
  automate,
}: {
  demo: boolean;
  location: string;
  all: Summary;
  leave: () => void;
  refresh: () => void;
  folder: Folder;
  change: (f: Folder) => void;
  auto: boolean;
  automate: (on: boolean) => void;
}) {
  const { t } = useText(),
    [remove, set] = useState<string>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function watch(action: string) {
    try {
      change(await invoke<Folder>("watch", { action }));
      fail("");
    } catch (e) {
      fail(errorText(e, t));
    }
  }
  async function erase() {
    wait(true);
    try {
      await invoke("erase", { source: remove });
      set(undefined);
      if (remove) refresh();
      else leave();
    } catch (e) {
      fail(errorText(e, t));
      set(undefined);
      if (!remove) leave();
    } finally {
      wait(false);
    }
  }
  return (
    <div className="settings wide">
      <section className="settings rise">
        <h2>
          <ShieldCheck />
          {t("Privacy center", "Centre de confidentialité")}
        </h2>
        <h3>{t("Storage", "Stockage")}</h3>
        <p>
          {demo
            ? t(
                "Fictional data generated in memory. No vault is open.",
                "Données fictives générées en mémoire. Aucun coffre ouvert.",
              )
            : t(
                "Local SQLCipher database and search index. Your passphrase is required each time you open the vault.",
                "Base SQLCipher et index de recherche locaux. La phrase secrète est requise à chaque ouverture.",
              )}
        </p>
        {!demo && <code>{location}</code>}
        <h3>
          {t("Permissions and connections", "Autorisations et connexions")}
        </h3>
        <p>
          {t(
            "No linked accounts, tokens, telemetry or network access required. Only the imports you confirm are kept. Keep source archives and exported PNGs safe. They are outside the vault.",
            "Aucun compte lié, jeton, télémétrie ou réseau requis. Seuls les imports que vous confirmez sont conservés. Protégez vos archives et les PNG exportés qui restent hors du coffre.",
          )}
        </p>
        {!demo && (
          <>
            <label className="choice">
              {t("Find my exports automatically", "Détecter mes exports")}
              <input
                type="checkbox"
                className="ml-auto"
                checked={auto}
                onChange={(e) => automate(e.target.checked)}
              />
            </label>
            <p>
              {t(
                "Looks through Downloads, Desktop and Documents when you unlock the vault or come back to the window. It opens ZIP, JSON, CSV and JS files, and WhatsApp text files, just enough to recognize an export. Nothing is imported without you.",
                "Parcourt Téléchargements, Bureau et Documents au déverrouillage et à votre retour dans la fenêtre. Les fichiers ZIP, JSON, CSV et JS, et les textes WhatsApp, sont ouverts juste assez pour reconnaître un export. Rien n’est importé sans vous.",
              )}
            </p>
            <h3>{t("Add another folder", "Ajouter un dossier")}</h3>
            <p>
              {t(
                "Search one more folder until you lock the vault or stop.",
                "Parcourir un dossier de plus jusqu’au verrouillage ou à l’arrêt.",
              )}
            </p>
            {folder && <code>{folder}</code>}
            <button
              className="outline"
              onClick={() => watch(folder ? "stop" : "choose")}
            >
              <FolderOpen size={17} />
              {folder
                ? t("Stop", "Arrêter")
                : t("Choose folder", "Choisir un dossier")}
            </button>
          </>
        )}
      </section>
      <section className="settings rise">
        <h2>
          <Database />
          {t("Stored platforms", "Plateformes enregistrées")}
        </h2>
        {sources
          .filter((s) => all.days.some((b) => b.source === s))
          .map((s) => (
            <div className="choice" key={s}>
              <Brand source={s} />
              {s}
              <span className="ml-auto subtle">
                {all.days.some((b) => b.source === s)
                  ? demo
                    ? t("Demo", "Démo")
                    : t("Imported", "Importé")
                  : t("No data", "Aucune donnée")}
              </span>
              {!demo && all.days.some((b) => b.source === s) && (
                <button
                  className="danger"
                  aria-label={t("Delete ", "Supprimer ") + s}
                  onClick={() => set(s)}
                >
                  <Trash2 size={17} />
                </button>
              )}
            </div>
          ))}
        {!demo && (
          <button className="outline danger" onClick={() => set("")}>
            {t("Delete entire vault", "Supprimer tout le coffre")}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      <AnimatePresence>
        {remove !== undefined && (
          <Modal
            title={
              t("Permanently delete", "Supprimer définitivement") +
              " " +
              (remove || t("all data", "toutes les données")) +
              " ?"
            }
            close={busy ? undefined : () => set(undefined)}
          >
            <p>
              {t(
                "This removes the selected data and search index. Original export files will remain. This cannot be undone.",
                "Les données sélectionnées et leur index seront supprimés. Les fichiers d’origine seront conservés. Action irréversible.",
              )}
            </p>
            <button
              disabled={busy}
              aria-busy={busy}
              className="outline danger"
              onClick={erase}
            >
              {busy && <Spin />}
              {busy
                ? t("Deleting…", "Suppression…")
                : t("Confirm deletion", "Confirmer la suppression")}
            </button>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
