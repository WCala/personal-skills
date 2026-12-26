# Skill di WCala

[English](README.md) · **Italiano**

Il catalogo di skill per [Personal](https://github.com/WCala/personal-app), un'app che ospita
piccoli programmi (skill) scaricati da repository GitHub e aperti dentro l'app. L'app usa
già questo catalogo come repository predefinito. Se lo hai tolto, riaggiungilo dalle
Impostazioni dell'app: `WCala/personal-skills`.

Questo file è anche la guida per chi vuole scrivere una skill o pubblicare un catalogo.

## Le skill di questo catalogo

| Skill | Cosa fa | Permessi |
| --- | --- | --- |
| [Blocco note](skills/blocco-note) | Appunti veloci, salvati nell'app. | Nessuno |
| [Lista desideri](skills/lista-desideri) | I giochi che vuoi comprare, su ogni piattaforma, con l'offerta più conveniente su Allkeyshop che puoi usare nel tuo paese. Impostazioni: negozi (ufficiali, preferiti, evitati), soglia per il negozio ufficiale. Serve Personal 0.1.7. | Rete: `www.allkeyshop.com`, `cdn.allkeyshop.com`. Sito aperto nell'app: `www.allkeyshop.com` |

L'interfaccia delle skill e i loro README (che l'app mostra come descrizione) sono in
italiano.

## Com'è organizzato un repository di catalogo

Qualunque repository fatto come questo può essere un catalogo:

```
catalog.json            nome del catalogo e di chi lo cura (facoltativo)
index.json              l'elenco che l'app legge (generato: non modificarlo a mano)
index.signed.json       index.json firmato da chi cura il catalogo (vedi «Firmare un catalogo»)
skills/<id>/            una cartella per skill: manifest.json, README.md, icona, pagina
scripts/build-index.mjs lo script che genera index.json
scripts/sign-index.mjs  lo script che lo firma
.gitattributes          * -text: i file arrivano all'app byte per byte
```

- **`catalog.json`**: `{ "name": "…", "maintainer": "…" }`, ciascuno fino a 80 caratteri.
  L'app li mostra accanto alle skill.
- **`index.json`**: per ogni skill, il manifest più l'elenco dei suoi file con dimensione e
  sha256. L'app lo legge per primo, e dopo ogni download confronta ogni file con lui: un
  file che non coincide annulla l'installazione, e resta la versione precedente. Si genera
  con `node scripts/build-index.mjs`; `node scripts/build-index.mjs --check` controlla
  soltanto, ed esce con un errore se va rigenerato. Lo script legge la cartella, non il
  commit, e salta i nomi di file che iniziano con un punto.
- **`index.signed.json`**: `index.json` firmato da chi cura il catalogo. Quando c'è, l'app
  (dalla 0.1.5, su Linux e Android) legge solo quello: vedi «Firmare un catalogo».
- **`.gitattributes`**: `* -text` impedisce a git di cambiare i fine riga. Le impronte si
  calcolano sui byte esatti, e un file convertito non coinciderebbe più.
- **Aggiungere il catalogo all'app**: nelle Impostazioni, campo «Repository delle skill»,
  scrivi `proprietario/repo` (oppure `proprietario/repo@ramo` per un ramo diverso da
  `main`) e premi «Aggiungi». L'app legge `index.json` e i file da
  `raw.githubusercontent.com`. Lo stesso campo accetta anche un indirizzo https della
  cartella principale del catalogo, oppure il percorso assoluto di una cartella del
  computer. L'app somma le skill di tutti i cataloghi in elenco; se due pubblicano una
  skill con lo stesso id, vale quella del primo in elenco, ma una skill già usata resta legata
  al catalogo da cui è arrivata. Aggiungi solo cataloghi di cui ti fidi: chi li cura decide quali skill ti vengono proposte.

## Firmare un catalogo

Dalla 0.1.5, su Linux e Android, l'app si fida di un catalogo fin dove arriva la sua firma.
Chi lo cura firma `index.json` con una chiave [minisign](https://jedisct1.github.io/minisign/)
che tiene solo sul suo computer, e pubblica il risultato accanto, in `index.signed.json`. Chi
ottiene l'accesso in scrittura al repository (un account o un token GitHub rubati) può cambiare
i file e `index.json`, ma non firmarli: l'app installa e aggiorna solo ciò che la chiave ha
firmato. `index.json` resta com'è: le app fino alla 0.1.4 leggono solo quello.

### Il file

```json
{
  "schema": 1,
  "index": "<il testo esatto di index.json>",
  "publicKey": "RWR4BfTypiEQlIXBfJfA9xVsU57u7X/2YNY/i7xERC0/uHScSAT7lnxa",
  "signature": "untrusted comment: …\n<base64>\ntrusted comment: …\n<base64>\n",
  "keyChange": {
    "publicKey": "<la chiave precedente>",
    "signature": "<firma minisign, con la chiave precedente, del testo della chiave nuova>"
  }
}
```

- `schema`: 1; un altro valore rifiuta il file. I campi sconosciuti si ignorano.
- `index`: il testo esatto di `index.json`, come stringa JSON. I suoi byte UTF-8 sono ciò che
  si firma, e l'unica cosa che l'app legge, dopo aver verificato la firma. Dentro,
  `generatedAt` è obbligatorio (RFC 3339).
- `publicKey`: la chiave pubblica minisign, la riga base64 di 56 caratteri del file `.pub`.
- `signature`: il testo intero del file `.minisig`. Si accettano solo le firme «prehashed»
  (quelle predefinite di minisign, senza `-l`).
- `keyChange` (facoltativo, per cambiare chiave): `publicKey` è la chiave precedente, e
  `signature` firma, con la chiave precedente, i 56 caratteri della `publicKey` nuova, senza a
  capo. Un cambio per file.
- Peso: al massimo 4 MiB + 64 KiB per il file, 2 MiB per `index` dopo la lettura.

### Firmare

Servono `minisign` (0.12 o successivo) e Node 22 o successivo. Copia
`scripts/sign-index.mjs` di questo repository nella `scripts/` del tuo catalogo.

1. Una volta, crea una chiave con una passphrase: `minisign -G -p <nome>.pub -s <nome>.key`.
   Tieni la chiave segreta e la sua passphrase fuori dal repository, con una copia in un posto
   sicuro: senza non puoi pubblicare nulla che le app che si fidano di te accettino. Pubblica
   la chiave pubblica (la seconda riga del file `.pub`) dove chi usa il catalogo può
   confrontarla, per esempio nel README del catalogo.
2. Dopo ogni `node scripts/build-index.mjs`:
   `node scripts/sign-index.mjs --key <nome>.key --public-key <nome>.pub`. minisign chiede la
   passphrase; lo script controlla la firma con la chiave pubblica, controlla che
   `generatedAt` sia una data vera, non più vecchia di quella dell'`index.signed.json` che
   sostituisce (né uguale con un altro testo), e scrive il file. Lo script non legge mai la
   chiave segreta: ne passa solo il percorso a minisign. `--expect-key <base64>` controlla
   anche che la chiave sia quella attesa.
3. Metti `index.json` e `index.signed.json` nello stesso commit.
   `node scripts/sign-index.mjs --check` dice se `index.signed.json` corrisponde
   all'`index.json` attuale e non è più vecchio di quello su `origin/main` (com'è in locale:
   prima `git fetch`), né della stessa data con un altro testo; con `--expect-key` confronta
   anche la chiave. Non verifica la firma.

Per cambiare chiave, firma con la chiave nuova e aggiungi
`--previous-key <vecchia>.key --previous-public-key <vecchia>.pub` (minisign chiede le due
passphrase): le app che si fidavano della chiave vecchia passano a quella nuova.

**Non annullare una pubblicazione con `git revert`.** L'app rifiuta un indice più vecchio di
uno che ha già accettato, quindi un `index.signed.json` rimesso com'era blocca il catalogo per
chi ha visto quello più nuovo. Si torna indietro in avanti: i file di prima con una versione
più alta, l'indice rigenerato e firmato di nuovo.

### Che cosa fa l'app

- **Questo catalogo** (`WCala/personal-skills`, su qualunque ramo, scritto come
  `WCala/personal-skills[@ramo]` o come il suo indirizzo `raw.githubusercontent.com`): la
  sua chiave è scritta nell'app, la `publicKey` qui sopra. Un `index.signed.json` mancante o
  rotto, un'altra chiave o un indice più vecchio lo bloccano, anche alla prima apertura.
- **Ogni altro catalogo, comprese le cartelle locali**: il primo `index.signed.json` valido
  fissa la sua chiave (fiducia al primo uso). Se su quel dispositivo è già installata una
  skill di quel catalogo, la chiave non si fissa da sola: le Impostazioni mostrano «firma da
  confermare», e gli aggiornamenti aspettano l'utente finché non preme «Fidati di questa
  chiave».
- **Un catalogo fissato** il cui file manca, è rotto, è firmato da un'altra chiave senza un
  `keyChange` valido, o è più vecchio dell'ultimo accettato è **bloccato**: da lì non si
  installa e non si aggiorna nulla, le skill già installate si aprono, e l'app dice perché.
  Quando la chiave è cambiata senza `keyChange`, le Impostazioni possono offrire «Fidati della
  chiave nuova», con le due chiavi da confrontare: mai per questo catalogo, né per una chiave
  che il catalogo ha già lasciato, una chiave che imita quella fissata o un indice più
  vecchio.
- Un `index.signed.json` presente ma non valido blocca un catalogo anche se non è mai stato
  fissato; solo un file assente vuol dire «non firmato».
- **Un catalogo che non ha mai firmato** funziona come prima, segnato «non firmato»; i suoi
  aggiornamenti non sono mai automatici.
- La scheda mostra il README di una skill, e il catalogo la sua icona, solo se il loro sha256
  coincide con l'indice (quello firmato, quando c'è).
- Prima di installare, l'app controlla che la voce della skill sia quella che l'utente ha
  visto nella scheda: se nel frattempo il catalogo è cambiato, lo dice e non installa nulla.

Su Windows per ora non cambia nulla: l'app legge `index.json` come prima.

## Creare una skill

Una skill è una cartella con una pagina web dentro. L'app la mostra in un riquadro isolato
e le offre alcune funzioni attraverso `window.personal`.

```
skills/my-skill/
  manifest.json     chi è e cosa chiede
  README.md         la descrizione mostrata nell'app (fino a 512 KB)
  icon.svg          l'icona: svg, png, webp o jpg, fino a 96 KB
  index.html        la pagina
  …                 tutti gli altri file che servono
```

Nomi dei file: lettere, cifre, `-`, `_` e `.`, con `/` tra le cartelle; nessuna parte può
iniziare con un punto; al massimo 200 caratteri per percorso. Al massimo 500 file per
skill, 20 MB per file, 60 MB in tutto.

### manifest.json

```json
{
  "id": "my-skill",
  "name": "My skill",
  "version": "1.0.0",
  "description": "One line that says what it is for.",
  "author": "Your name",
  "kind": "skill",
  "entry": "index.html",
  "icon": "icon.svg",
  "permissions": ["net"],
  "net": { "allow": ["api.example.com", "www.example.com"] },
  "platforms": ["windows", "linux", "android"],
  "settings": [
    { "id": "threshold", "type": "number", "label": "Threshold (€)", "default": 5.99, "min": 0, "max": 50 }
  ]
}
```

| Campo | Obbligatorio | Note |
| --- | --- | --- |
| `id` | sì | Uguale al nome della cartella. Minuscole, cifre e trattini, 2–48 caratteri; inizia con una lettera, non finisce con un trattino. |
| `name` | sì | Fino a 60 byte, senza a capo, caratteri di controllo o caratteri nascosti (per esempio quelli che invertono il verso della scrittura). |
| `version` | sì | 1–32 caratteri: lettere, cifre, `.`, `-`, `+`. Cambiala a ogni pubblicazione: è così che l'app propone l'aggiornamento. |
| `description` | no | Fino a 300 byte. |
| `author` | no | Chi ha creato la skill, fino a 80 caratteri. Se manca, l'app mostra chi cura il catalogo. |
| `kind` | no | `skill` (predefinito) o `connector`. I connettori non sono ancora attivi. |
| `entry` | no | La pagina da aprire, un file `.html` dentro la skill. Predefinito `index.html`. |
| `icon` | no | Percorso dell'icona dentro la skill: `.svg`, `.png`, `.webp`, `.jpg` o `.jpeg`, fino a 96 KB. |
| `permissions` | no | `net` (rete). `notifications` è accettato ma non ancora attivo. L'archivio privato non richiede permessi. |
| `net.allow` | con `net` | Gli host raggiungibili, ciascuno per intero, come nomi in minuscolo con almeno un punto: niente indirizzi IP, niente `*.` (sotto molti nomi chiunque può aprire un sito), nessun nome di questa macchina o della rete di casa (`localhost`, `.local`, `.lan`, `.internal`, `.home.arpa`, con o senza il punto finale: l'app non li raggiunge). Non ammesso senza il permesso `net`. Se la tua skill aveva `*.example.com`, elenca gli host che usa (`www.example.com`, `api.example.com`): una copia già installata perde il modello, o il nome della rete di casa, e tiene gli altri host. |
| `net.pace` | con `net` | Il ritmo che la skill tiene con un sito: `{ "example.com": 5 }` vuol dire almeno 5 secondi tra due sue richieste a `example.com` o a un suo sottodominio. Un dominio semplice in minuscolo (senza `*.`, mai un nome della rete di casa), secondi interi da 1 a 60, al massimo 8 domini, mai un dominio dentro un altro. Vedi «Rete» qui sotto. |
| `site` | con `net` | I siti che la skill può aprire dentro l'app, e le pagine il cui indirizzo torna a lei: `{ "hosts": [...], "picks": [...] }`. Vedi «Aprire un sito dentro l'app» qui sotto. Dall'app 0.1.7: vuole `minAppVersion` almeno `"0.1.7"`, altrimenti il manifest si rifiuta. |
| `platforms` | no | Vuoto o assente = tutte. Valori: `windows`, `linux`, `macos`, `android`. L'app non installa una skill su una piattaforma che non elenca. |
| `provides` | no | Dati che la skill offrirà ai connettori, in sola lettura: `[{ "id": "…", "description": "…" }]`. Non ancora usato. |
| `requires` | no | Solo per i connettori: le skill di cui leggono i dati. |
| `settings` | no | Le impostazioni che l'app mostra per la skill: vedi «Impostazioni» qui sotto. |
| `minAppVersion` | no | L'app più vecchia che può far girare questa versione della skill, come 1–4 numeri (`"0.1.4"`). Un'app più vecchia non la installa e non la aggiorna, e la scheda della skill dice «Serve Personal 0.1.4: aggiorna l'app». Dall'app 0.1.4: vedi «Versioni precedenti dell'app». |
| `resetDataBelow` | no | Una versione della skill, come 1–4 numeri, mai più alta di `version` (che deve essere fatta di numeri anche lei). Aggiornando da una versione più bassa i dati della skill si azzerano, dopo la conferma dell'utente. Solo per un aggiornamento che non può tenere i dati di prima: vedi «Aggiornare una skill». Dall'app 0.1.4. |

L'app controlla ogni manifest. Uno non valido non compare nel catalogo: in fondo all'elenco
delle skill l'app dice quali skill ha ignorato, e perché.
Un'eccezione, dall'app 0.1.6: un manifest che contiene la chiave
`$serde_json::private::RawValue` come prima chiave di un oggetto, a qualunque profondità, rende
illeggibile l'intero indice, e il catalogo mostra un errore al posto delle sue skill.

### La pagina

La pagina carica l'SDK dall'app, a un percorso fisso: non copiarlo nella skill.

```html
<script src="/__sdk__/sdk.js"></script>
```

Una skill minima completa, con il solo archivio. `skills/my-notes/manifest.json`:

```json
{
  "id": "my-notes",
  "name": "My notes",
  "version": "1.0.0",
  "description": "Quick notes, saved in the app.",
  "author": "Your name"
}
```

`skills/my-notes/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My notes</title>
  </head>
  <body>
    <form id="add">
      <input id="text" required maxlength="500" />
      <button>Add</button>
    </form>
    <ul id="list"></ul>
    <script src="/__sdk__/sdk.js"></script>
    <script>
      (async () => {
        await personal.ready();
        const notes = personal.storage.collection("notes");
        const list = document.getElementById("list");
        const text = document.getElementById("text");

        async function draw() {
          const docs = await notes.list();
          list.replaceChildren(...docs.map(({ data }) => {
            const li = document.createElement("li");
            li.textContent = typeof data.text === "string" ? data.text : "";
            return li;
          }));
        }

        document.getElementById("add").addEventListener("submit", async (event) => {
          event.preventDefault();
          await notes.add({ text: text.value });
          text.value = "";
        });

        notes.onChange(draw); // also when data arrives from a backup or another device
        draw();
      })();
    </script>
  </body>
</html>
```

Poi `node scripts/build-index.mjs`, e la skill è nel catalogo. Lo script controlla solo una
parte del manifest: se l'app lo rifiuta, il motivo è in fondo all'elenco delle skill.
`README.md` e icona sono facoltativi, ma l'app li mostra nella scheda della skill.

Su Android il webview disegna un riquadro su ogni elemento che l'utente tocca. L'app lo
toglie dalle sue pagine, ma non tocca il riquadro della skill: per toglierlo anche lì, metti
`-webkit-tap-highlight-color: transparent;` nel `:root` della skill, e tieni uno stile
`:focus-visible` visibile per la tastiera.

### README.md

L'app mostra il `README.md` della skill nella sua scheda, come descrizione. Per tenere la
scheda corta, chiudi la parte per chi usa la skill con questa riga:

```markdown
<!-- personal:end -->
```

- **Sopra la riga**: ciò che serve prima di installare la skill e mentre la si usa: che cosa
  fa, come si usa, che cosa chiede e perché.
- **Sotto la riga**: ciò che serve solo a chi sviluppa: i campi delle raccolte in `provides`,
  come le leggono i connettori, come costruire o provare la skill, le licenze dei file che
  includi.
- La riga non deve contenere altro (a parte gli spazi ai lati), scritta esattamente così.
  Dentro un blocco di codice delimitato (`` ``` `` o `~~~`) non conta, quindi puoi mostrarla
  come esempio; non rientrarla. Se compare più volte vale la prima. Senza, la scheda mostra
  tutto il README.
- Non è un modo per nascondere qualcosa: ciò che sta sotto la riga resta pubblico nel
  repository su GitHub, e l'app scarica comunque tutto il file; smette solo di mostrarlo lì.
- Le versioni dell'app fino alla 0.1.3 non conoscono la riga e mostrano tutto il README.

## Strumenti che servono

- **Per scrivere una skill**: solo un editor di testo. Nessuna libreria, nessuna build:
  HTML, JavaScript e CSS come li legge il browser.
- **Per generare `index.json`**: Node 22 o successivo, per `scripts/build-index.mjs`.
- **Per firmarlo**: [minisign](https://jedisct1.github.io/minisign/) 0.12 o successivo, per
  `scripts/sign-index.mjs`.
- **Per provarla nell'app**: la versione di sviluppo di
  [personal-app](https://github.com/WCala/personal-app), che vuole Node 22+, Rust e i
  [prerequisiti di Tauri](https://tauri.app/start/prerequisites/) per il tuo sistema. Poi,
  in `personal-app`: `npm ci`, e
  `PERSONAL_REGISTRY="<cartella del catalogo>" npm run tauri dev` (vedi «Provare una skill»
  qui sotto).

## Lavorare con l'app: `window.personal`

Ogni richiesta all'app restituisce una promessa. Quando l'app rifiuta, la promessa viene rifiutata
con un `Error` il cui messaggio dice perché. I messaggi dell'app sono in italiano; i
principali sono citati qui sotto.

### Pronto e limiti

```js
const ctx = await personal.ready();
// { sdk, skill: { id, name, version }, theme: { accent, accentInk }, platform, locale, maxInFlight }
```

Chiamala una volta all'avvio; le chiamate successive danno la stessa risposta, disponibile
anche come `personal.context`. `platform` è il sistema dell'app (`linux`, `windows`,
`android`…), `locale` la lingua del dispositivo.

Una skill può avere **al massimo 128 richieste in corso** (`maxInFlight`) verso l'app:
archivio, rete, impostazioni, paese, link (un `openExternal` occupa il posto mentre
l'utente decide). Oltre, la richiesta fallisce subito con «Troppe richieste in
corso (al massimo 128): aspetta le risposte prima di mandarne altre». Non riprovare in un
ciclo: aspetta le risposte (`await`) o scrivi a blocchi. Una richiesta occupa il posto
finché l'app non risponde, anche se nel frattempo la pagina si ricarica.

### Archivio

Documenti JSON raccolti in raccolte con un nome. Ogni skill vede solo i propri. Non serve
nessun permesso.

```js
const expenses = personal.storage.collection("expenses");

const doc = await expenses.add({ amount: -12.5, bank: "Example" }); // generated id, ordered in time
await expenses.put("preferences", { currency: "EUR" });           // id chosen by you
const one = await expenses.get(doc.id);       // { id, data, updated } or null
const all = await expenses.list();            // [{ id, data, updated }] in id order
const some = await expenses.list({ prefix: "2026-11", limit: 100 });
await expenses.delete(doc.id);                // true if it existed

const stop = expenses.onChange(({ collection, id }) => redraw()); // id may be null: see below
```

- Nomi delle raccolte (fino a 64 caratteri), id e prefissi (fino a 128): lettere, cifre,
  `-`, `_`, `.`, `:`. Un documento può pesare al massimo 256 KB come JSON («Documento
  troppo grande (max 256 KB)»). `list()` restituisce al massimo 5000 documenti.
- `add()` crea id ordinati per momento di creazione, quindi `list()` restituisce i
  documenti nell'ordine in cui sono stati creati.
- **Un documento per elemento** (una spesa, una nota), non un documento con tutta la lista:
  quando due dispositivi cambiano lo stesso documento vince l'ultima modifica, per intero.
- Le raccolte il cui nome inizia con `_` sono dell'app: una skill può leggerle ma non
  scriverle («le raccolte che iniziano con «_» sono riservate all'app»). Per le
  impostazioni, usa `personal.settings`.
- **`onChange` può arrivare senza `id`.** Di solito `id` è il documento cambiato. Quando ne
  cambiano molti insieme (l'utente importa un backup, arrivano dati da un altro
  dispositivo) l'app manda **un solo avviso per raccolta, con `id: null`**. Anche le
  scritture di tutti i giorni sono raggruppate: gli avvisi di una raccolta partono 16 ms
  dopo il primo cambiamento e al massimo 20 al secondo; se in quel tempo sono cambiati più
  documenti, l'avviso è uno solo e senza `id`. L'ultimo cambiamento ha sempre il suo
  avviso. La regola che vale sempre: a ogni `onChange` **rileggi la raccolta** con `list()`
  e ridisegna. Non contare gli avvisi: uno solo può voler dire migliaia di documenti.
  `onChange` restituisce una funzione che ferma gli avvisi.
- Ridisegna da `onChange`, non dopo ogni tua scrittura: scatta anche per i cambiamenti che
  non vengono dalla pagina.
- `localStorage`, `IndexedDB` e i cookie non sono disponibili nel riquadro: usa l'archivio.
- L'utente può esportare i dati della skill in un file e reimportarli, dal menu dell'app
  («Altre azioni»): tutte le raccolte, impostazioni comprese. Lo fa l'app; non c'è una
  funzione dell'SDK. Ciò che leggi può quindi venire da un file scritto altrove o da
  un'altra versione della skill: **ricontrolla i dati prima di usarli** (un indirizzo prima
  di una richiesta, un numero prima di un calcolo), come faresti con una risposta dalla
  rete.

### Impostazioni

Si dichiarano nel manifest, campo `settings`. L'app le mostra nelle sue Impostazioni, in
una sezione con l'icona e il nome della skill, le disegna con i suoi componenti e ne
custodisce i valori: lì il codice della skill non gira.

```json
"settings": [
  { "id": "alerts", "type": "boolean", "label": "Show alerts", "default": true },
  { "id": "threshold", "type": "number", "label": "Threshold (€)", "default": 5.99, "min": 0, "max": 50 },
  { "id": "greeting", "type": "text", "label": "Greeting", "default": "Hello" },
  { "id": "order", "type": "choice", "label": "Order", "default": "price",
    "options": [{ "value": "price", "label": "By price" }, { "value": "date", "label": "By date" }] },
  { "id": "avoided-sites", "type": "list", "label": "Sites to avoid", "default": [] }
]
```

| Campo | Note |
| --- | --- |
| `id` | Come l'id di una skill: minuscole, cifre e trattini, 2–48 caratteri. Diverso per ogni voce. |
| `type` | `boolean`, `number`, `text` (fino a 200 caratteri), `choice`, `list` (fino a 200 testi non vuoti, ognuno fino a 200 caratteri), `marks` (vedi «Segni a tre stati» qui sotto). I testi non possono contenere a capo, altri caratteri di controllo o caratteri nascosti. |
| `label` | Il nome mostrato all'utente, 1–60 caratteri, con le stesse regole dei testi. Mostrato come testo, mai come HTML. |
| `default` | Obbligatorio per ogni tipo tranne `marks` (che non ne ha), e deve essere un valore valido per la voce. Tutti i predefiniti insieme: al massimo 16 KB. |
| `min`, `max` | Solo per `number`, facoltativi. |
| `options` | Solo per `choice`, obbligatorie: da 2 a 30 scelte `{ value, label }`, ognuna fino a 60 caratteri. Si salva `value`. |
| `scope` | Facoltativo, dall'app 0.1.6. Solo `"device"`: il valore resta su questo dispositivo (vedi «Impostazioni del dispositivo» qui sotto). Non per `marks`. |
| `page` | Facoltativo, dall'app 0.1.6: l'`id` di una delle `settingsPages` (vedi «Pagine» qui sotto). Senza, la voce sta nella pagina principale. |
| `platformDefault` | Solo con `scope`, facoltativo: un oggetto da piattaforma (`windows`, `linux`, `macos`, `android`) a valore, il predefinito su quella piattaforma al posto di `default`, che resta obbligatorio. Ogni valore passa gli stessi controlli di `default`. |

Al massimo 20 voci. Un manifest con una dichiarazione sbagliata viene rifiutato.

```js
const values = await personal.settings.get();   // { alerts: true, threshold: 5.99, … }
await personal.settings.set("avoided-sites", [...values["avoided-sites"], "EXAMPLE"]);
```

- `get()` restituisce tutte le voci dichiarate; una voce mai cambiata vale il suo
  `default`, anche quando una versione nuova della skill lo cambia: l'app salva solo i
  valori scelti dall'utente (o dalla skill).
- `set(id, valore)` cambia una voce e restituisce tutti i valori. Per una `list` si scrive
  l'elenco intero. L'app rifiuta una voce non dichiarata («La skill non ha dichiarato
  l'impostazione …») e un valore del tipo sbagliato o fuori dai limiti («Impostazione …:
  …»).
- Nelle Impostazioni dell'app l'utente cambia ogni voce; di una `list` vede gli elementi e
  può toglierli, ma non aggiungerne: quelli li aggiunge la skill.
- L'app avverte l'utente che le voci le ha definite la skill e che la skill legge ciò che
  ci scrive: non usarle mai per chiedere password o altri segreti.
- I valori stanno nell'archivio della skill, nella raccolta riservata `_impostazioni`, in un
  solo documento (al massimo 256 KB): entrano nel backup, si cancellano con i dati della
  skill, e tra dispositivi vince l'ultima modifica per tutte le voci insieme. Fanno
  eccezione le voci con `scope`: vedi sotto.

**Pagine (`settingsPages`, dall'app 0.1.6).** Quando le voci sono tante, alcune possono stare in
una pagina a sé. Dichiara le pagine accanto a `settings`, e dai `page` a ogni voce che va lì:

```json
"settingsPages": [{ "id": "stores", "label": "Stores" }],
"settings": [
  { "id": "threshold", "type": "number", "label": "Threshold (€)", "default": 5.99, "min": 0, "max": 50 },
  { "id": "avoided-sites", "type": "list", "label": "Sites to avoid", "default": [], "page": "stores" }
]
```

- Da 1 a 6 pagine, mostrate in quest'ordine; `id` come l'id di una voce, `label` come
  l'etichetta di una voce (1–60 caratteri). Niente pagine dentro le pagine.
- L'app rifiuta un manifest con un `id` ripetuto o non valido, una `page` non dichiarata o una
  pagina senza voci.
- La pagina principale mostra le voci senza `page`, poi una riga per pagina, poi «Novità», la
  riga dell'app con gli aggiornamenti registrati su questo dispositivo (ce l'ha ogni skill,
  anche senza impostazioni). L'utente apre una pagina dalla sua riga, e Indietro torna a quella
  riga.
- Per la skill non cambia nulla: `get()` e `set()` vedono tutte le voci, dovunque si mostrino.
- Su Windows, dove l'app non si può ancora provare, tutte le voci stanno in una pagina, come
  prima della 0.1.6.

**Impostazioni del dispositivo (`scope`, dall'app 0.1.6).** Per una scelta che appartiene a
un dispositivo più che all'utente, come i gesti su un telefono, una voce può dire
`"scope": "device"`:

```json
{ "id": "swipe", "type": "boolean", "label": "Swipe on rows", "default": false,
  "scope": "device", "platformDefault": { "android": true } }
```

- Il valore resta su questo dispositivo: non si sincronizza, non entra nel backup, e
  importare o ripristinare un backup non lo cambia. Sotto la voce l'app scrive «Vale solo su
  questo dispositivo.».
- L'app non copia mai il valore fuori dal dispositivo, ma la skill lo riceve: se lo salva nei
  suoi dati, viaggia con quelli. Come in ogni impostazione, non metterci mai un segreto.
- `get()` e `set()` non cambiano: la skill legge e scrive la voce come ogni altra.
- Una voce mai cambiata vale il suo `platformDefault` per la piattaforma su cui gira l'app,
  altrimenti il suo `default`.
- Un manifest con `scope` vuole `minAppVersion` almeno `"0.1.6"`, altrimenti è rifiutato.
- Se una versione nuova dà `scope` a una voce che esiste già, il suo valore riparte dal
  predefinito su ogni dispositivo. Il valore di prima resta nelle impostazioni della skill che si sincronizzano,
  inutilizzato: se una versione successiva riporta la voce a normale, torna a valere. Se una
  versione riporta una voce dal dispositivo a normale, il valore tenuto sul dispositivo se ne
  va, e la voce ha il valore sincronizzato di prima, se c'è, altrimenti il predefinito.
- **Su Windows**, dove l'app non si può ancora provare, una voce con `scope` si comporta da
  voce normale: `platformDefault` si ignora, la nota non c'è, e il valore si sincronizza ed
  entra nel backup.
- Cancellare i dati della skill («Elimina anche i dati», o un azzeramento chiesto da una
  versione nuova) cancella anche questi valori.

**Segni a tre stati (`marks`, dall'app 0.1.4).** Per un elenco di cose che l'utente segna una
per una, quando l'elenco non si conosce mentre scrivi il manifest (i negozi nominati da una
pagina, le etichette negli appunti dell'utente). Il manifest dichiara la voce e i suoi gruppi;
gli elementi li fornisce la skill mentre gira; l'app li mostra nelle sue Impostazioni, ognuno
con un comando a tre stati: sì, no, o niente.

```json
{ "id": "stores", "type": "marks", "label": "Stores",
  "groups": [
    { "id": "official", "label": "Official stores", "note": "Shown for reference" },
    { "id": "pc", "label": "PC stores", "min": 1 },
    { "id": "keys", "label": "Key shops", "note": "Tick: preferred. Cross: avoided." }
  ] }
```

| Campo | Note |
| --- | --- |
| `groups` | Solo per `marks`, obbligatorio: da 1 a 12 gruppi, mostrati in quest'ordine. |
| `groups[].id` | 1–64 caratteri tra minuscole, cifre e trattini. Diverso per ogni gruppo. |
| `groups[].label` | 1–60 caratteri, testo semplice. |
| `groups[].note` | Facoltativa: una riga, 1–80 caratteri, mostrata sotto l'etichetta. Usala per dire che cosa vogliono dire sì e no. |
| `groups[].min` | Facoltativo, 1–500: quanti elementi del gruppo devono restare non segnati "no". |

```js
await personal.settings.setOptions("stores", [
  { id: "console", label: "Console store IT", group: "official", readOnly: true },
  { id: "store-a", label: "Store A", group: "pc" },
  { id: "61", label: "Shop one", group: "keys" },
]);
const { stores } = await personal.settings.get();          // { "61": "no" }
await personal.settings.set("stores", { ...stores, "store-a": "yes" });
```

- `setOptions(id, elementi)` fornisce l'elenco intero, nell'ordine in cui mostrarlo, e
  restituisce tutti i valori. Al massimo 500 elementi; `id` di 1–64 caratteri tra minuscole,
  cifre e trattini, senza doppioni; `label` di 1–80 caratteri di testo semplice, con almeno
  una lettera o una cifra, solo spazi semplici e singoli (nessuno agli estremi), niente a capo,
  caratteri di controllo o nascosti, al massimo 4 segni di fila che non sono lettere né cifre,
  e diversa dalle altre etichette del suo gruppo (ripulisci ciò che arriva da una pagina web
  prima di passarlo); `group` uno dei gruppi dichiarati; `readOnly: true` per un elemento che
  si mostra ma non si segna; nessun altro campo; 96 KB per tutto l'elenco, 256 KB per tutti
  gli elenchi della skill insieme. Un elemento che non passa rifiuta tutta la chiamata, e non
  cambia nulla. Chiamala all'avvio e ogni volta che l'elenco cambia: un elenco uguale a quello
  salvato non scrive nulla.
- Il valore è una mappa dall'id dell'elemento a `"yes"` o `"no"`; un elemento senza segno
  non c'è. `set(id, mappa)` scrive i segni di tutti gli elementi dell'elenco: uno che manca
  nella mappa perde il segno. Ogni chiave deve essere un elemento dell'elenco che non è
  `readOnly`.
- Una scrittura che lascerebbe un gruppo con meno di `min` elementi non segnati "no" è
  rifiutata («Impostazione …: in «…» deve restare almeno 1 elemento non escluso»), dalle
  Impostazioni dell'app come dalla skill. Un elemento `readOnly` non si segna mai, quindi
  conta tra quelli rimasti.
- Che cosa vogliono dire sì e no lo decide la skill: dillo nella `note` del gruppo.
- L'elenco si salva con i dati della skill, in un secondo documento di `_impostazioni`
  (`opzioni`): si sincronizza ed entra nel backup, così un dispositivo su cui la skill non è
  mai stata aperta lo mostra subito. `settings.get` non lo restituisce: è la skill che lo
  fornisce.
- I segni di elementi che non sono nell'elenco, o che sono `readOnly`, non vengono
  restituiti, ma restano salvati, e una scrittura non li tocca: se per errore fornisci un
  elenco più corto, i segni dell'utente tornano con quello intero. Per un'impostazione si
  salvano al massimo 500 segni: oltre, cadono per primi quelli non restituiti.
- Un'app fino alla 0.1.7 toglie i segni non restituiti alla prima scrittura dei segni: una
  skill che toglie un gruppo, ne cambia l'`id` o rende `readOnly` un elemento chiede una
  versione successiva con `minAppVersion`.
- In una skill già pubblicata non aggiungere né alzare un `min`, non spostare elementi in un
  altro gruppo e non sostituire gli elementi di un gruppo che ha un `min`: i segni salvati
  potrebbero lasciare il gruppo sotto il minimo, e allora nessun segno di quell'impostazione
  viene restituito.
- L'app ricontrolla elenco e segni a ogni lettura: ciò che non passa resta fuori.
- Un'app prima della 0.1.4 non conosce `marks` e lascia tutta la skill fuori dal suo catalogo
  (la versione che ha installato resta).

### Rete

Serve il permesso `net` con gli host in `net.allow`.

```js
const r = await personal.net.fetch("https://api.example.com/v1/prices?game=x", {
  method: "GET",
  headers: { accept: "application/json" },
});
if (r.ok) {
  const data = await r.json(); // or await r.text()
}
// r = { status, ok, url, headers, text(), json() }
```

- Solo https, porta standard, nessuna credenziale nell'indirizzo, solo host in `net.allow`, mai
  un nome di questa macchina o della rete di casa (`localhost`, `.local`, `.lan`, `.internal`,
  `.home.arpa`: rifiutati con `code` `address`); i reindirizzamenti si seguono (al massimo 5) e devono rispettare le stesse regole.
  Altrimenti la promessa viene rifiutata (per esempio «l'host «…» non è tra quelli
  dichiarati dalla skill»).
- Metodi: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`; `body` è un testo. L'app toglie
  le intestazioni `host`, `cookie`, `content-length`, `connection`, `proxy-*` e `sec-*`.
  Dall'app 0.1.3, in un reindirizzamento verso un altro host restano solo `accept` e
  `accept-language` (un token per un host non arriva mai a un altro); quando il
  reindirizzamento toglie il corpo, cadono anche le intestazioni `content-*`.
- La richiesta parte dal backend dell'app, quindi non valgono le regole CORS del sito.
  Delle intestazioni della risposta tornano solo `content-type`, `etag`, `last-modified` e
  `cache-control`; il corpo arriva come testo, fino a 5 MB. Tempo massimo: 25 secondi.
- Dall'app 0.1.3 l'app raggiunge solo indirizzi pubblici: un host dichiarato che porta al
  dispositivo stesso, alla rete di casa o a un altro intervallo non pubblico si rifiuta
  (`address`), alla prima richiesta e a ogni reindirizzamento.
- `fetch()` del browser funziona solo per i file della skill stessa e per l'SDK. Immagini (`<img>`) e
  media si possono caricare dagli host in `net.allow`.

Quando l'app rifiuta, l'errore ha, dall'app 0.1.3, un `code` accanto al messaggio (il
messaggio resta lo stesso testo in italiano):

| `code` | Quando |
| --- | --- |
| `permission` | Manca il permesso `net`, o l'host non è in `net.allow`. |
| `address` | Non https, una porta, credenziali, un indirizzo IP, un indirizzo non valido, o un host che porta a un indirizzo non pubblico. |
| `network` | Nessuna connessione, tempo scaduto, troppi reindirizzamenti o uno sbagliato. |
| `too_large` | La risposta supera il limite (5 MB per `fetch`, 2 MB per `image`). |
| `rate` | Il prossimo turno del ritmo del sito (`net.pace`) è a più di 10 secondi; `error.retryAfterMs` dice fra quanti millisecondi un turno è libero. |
| `not_image` | `image`: i byte non sono di un JPEG, PNG, GIF o WebP. |

Un parametro sbagliato (per esempio un metodo non ammesso) non ha `code`.

```js
try {
  await personal.net.fetch(url);
} catch (e) {
  if (e.code === "rate") setTimeout(riprova, e.retryAfterMs);
}
```

**Il ritmo di un sito** (`net.pace` nel manifest, app 0.1.3): prima di ogni richiesta e di ogni
reindirizzamento verso un dominio con un ritmo, l'app prende il turno successivo: lo aspetta se
arriva entro 10 secondi, altrimenti rifiuta con `rate` e non parte nulla. I turni sono per
dominio sul dispositivo (su Linux condivisi con gli altri programmi dell'utente che tengono la
stessa regola; su Windows il ritmo non c'è ancora). Quando due skill installate dichiarano lo
stesso dominio, ognuna tiene il numero di secondi più severo; solo se lo scrivono allo stesso
modo (`example.com` e `www.example.com` sono due ritmi separati). Tieni comunque una tua coda: il
ritmo dell'app è un minimo, non un pianificatore.

**Immagini** (app 0.1.3):

```js
const img = await personal.net.image("https://cdn.example.com/cover.webp");
// { dataUrl: "data:image/webp;base64,…", type: "image/webp", bytes: 48213 }
```

- Le stesse regole di `fetch` (https, host di `net.allow` a ogni reindirizzamento, indirizzi
  pubblici, il ritmo); solo `GET`, senza nulla della skill oltre all'indirizzo. Al massimo 2 MB
  e 15 secondi.
- Il tipo si riconosce dai primi byte, non dal nome né dal `Content-Type`: JPEG, PNG, GIF o
  WebP; tutto il resto si rifiuta (`not_image`). L'indirizzo `data:` usa quel tipo.
- Serve a tenere un'immagine (per esempio ridisegnata piccola su un canvas e salvata):
  un'immagine `data:` non fa altre richieste. Una salvata è un dato come gli altri:
  controllala prima di mostrarla.

Per distanziare le richieste a un sito anche quando la skill si chiude e si riapre:

```js
const ms = await personal.net.sinceLastFetch("https://www.example.com/");
// millisecondi dall'ultima personal.net.fetch di questa skill verso quell'host su questo
// dispositivo; se non ce n'è stata nessuna, dall'avvio dell'app
```

- Per l'indirizzo valgono le regole di `fetch` (conta solo l'host). Il tempo lo misura l'app
  con un orologio che non segue quello del dispositivo, quindi cambiare l'ora non lo sposta;
  non si salva e non si sincronizza: riparte quando l'app si riavvia.
- Arriva con l'app 0.1.2: controlla che ci sia (`typeof personal.net.sinceLastFetch ===
  "function"`) prima di usarlo.

### Aprire un link

Il riquadro non può aprire pagine da solo (`<a target="_blank">` e `window.open` non
funzionano). Per mandare l'utente su una pagina:

```js
await personal.app.openExternal("https://www.example.com/product/42");
```

- Serve il permesso `net`, con le stesse regole di `net.fetch`: solo https, solo gli host
  in `net.allow`.
- **L'app chiede conferma all'utente ogni volta**, mostrando l'indirizzo completo. La
  promessa si risolve quando il link è stato aperto e viene rifiutata se l'utente annulla
  («Apertura annullata»): gestisci il rifiuto senza riprovare da solo.
- Una richiesta alla volta: mentre l'utente sta decidendo, le altre vengono respinte. Dopo
  un rifiuto si aspettano 3 secondi, dopo un'apertura 1 secondo («Troppe richieste di
  apertura di seguito»). Chiamalo solo in risposta a un tocco dell'utente.
- Se l'utente lascia la skill mentre la richiesta è aperta, vale come un rifiuto.

### Aprire un sito dentro l'app

Dall'app 0.1.7, su Linux e su Android 9 o successivi. L'utente naviga un sito in una vista
dell'app, e la skill riceve l'indirizzo della prima pagina che apre tra quelle dichiarate:
per esempio, l'utente cerca sul sito e la tua skill riceve il prodotto che ha scelto.

```json
"permissions": ["net"],
"net": { "allow": ["www.example.com"] },
"site": {
  "hosts": ["www.example.com"],
  "picks": ["https://www.example.com/product/*"]
},
"minAppVersion": "0.1.7"
```

```js
button.hidden = true;
await personal.ready();
button.hidden = !personal.supports("site");

button.addEventListener("click", async () => {
  try {
    const result = await personal.site.pick("https://www.example.com/search?q=lamp");
    if (result.outcome === "picked") showProduct(result.url);
    // altrimenti { outcome: "closed", reason }: l'utente è tornato senza scegliere
  } catch (e) {
    if (e.code === "gesture") say("Tocca di nuovo per aprire il sito.");
  }
});
```

**Nel manifest**

- `hosts`: da 1 a 4 host, scritti per intero, ciascuno anche in `net.allow`.
- `picks`: da 1 a 8 schemi `https://host/percorso`, fino a 200 caratteri, su uno di quegli
  host, senza `?` né `#`. `*` sta per uno o più caratteri dentro una parte del percorso: non
  prende mai una `/`. Le maiuscole contano; una `/` alla fine no.
- L'app li mostra tutti e due all'installazione. Un aggiornamento che aggiunge un host o uno
  schema, o ne cambia uno, aspetta il sì dell'utente.

**L'indirizzo che apri** deve essere https, su uno degli `hosts`, fino a 2048 caratteri, e non
deve essere già una scelta.

**Che cosa torna**

| `outcome` | Con | Quando |
| --- | --- | --- |
| `picked` | `url` | L'utente è arrivato a una pagina tra i `picks`. L'indirizzo è senza `?…` e senza `#…`: possono portare codici di sessione. |
| `closed` | `reason: "button"` | L'utente ha chiuso la vista. |
| `closed` | `reason: "back"` | Solo Android: Indietro dalla prima pagina. |
| `closed` | `reason: "left"` | La pagina è andata su un altro dominio. I sottodomini dello stesso dominio vanno bene. |
| `closed` | `reason: "failed"` | La vista è finita da sé: per esempio, su Android l'utente è uscito dall'app ed è rientrato dalla sua icona. |

Controlla l'indirizzo come ogni altra cosa che arriva da fuori: dove portano le pagine lo
decide il sito. Una scelta conta solo dopo che l'utente ha toccato la pagina o ci ha scritto:
dove il sito manda la pagina da sé, la pagina si vede e non torna nulla.

**Quando l'app rifiuta**, l'errore ha un `code`:

| `code` | Quando |
| --- | --- |
| `permission` | L'host non è in `site.hosts`. |
| `address` | L'indirizzo non segue le regole qui sopra. |
| `gesture` | L'utente non ha toccato la skill subito prima. Chiama `pick` direttamente nel gestore di un tocco. Chiedi un altro tocco, non riprovare da solo. |
| `busy` | C'è già un sito aperto: uno alla volta. |
| `unavailable` | Non su questo dispositivo: Windows, Android prima della 9, o un sistema Linux dove il motore web non può isolare il sito. |

- La skill non vede mai la pagina, il suo contenuto, i suoi cookie né gli altri indirizzi
  visitati. L'app non aggiunge nulla alla pagina. Il sito non ha scaricamenti, file,
  fotocamera, microfono, posizione, notifiche né schermo intero.
- I cookie dei siti restano sul dispositivo, separati dai dati delle skill, in un posto solo
  per tutte le skill: chi è entrato in un sito da una skill ci risulta entrato anche da
  un'altra. «Cancella i dati dei siti», nelle Impostazioni dell'app, li cancella.
- Aprire un sito segna il ritmo del suo dominio (`net.pace`) come una richiesta fatta adesso;
  ciò che l'utente naviga poi non lo segue.

### Paese

```js
const country = await personal.app.paese(); // "IT"
```

Il paese dell'utente come codice di due lettere (ISO 3166-1): quello scelto nelle
Impostazioni dell'app, altrimenti quello che l'app ricava dalla lingua del dispositivo,
altrimenti `IT`. Non serve nessun permesso e non usa la posizione. Se l'utente lo cambia
mentre la skill è aperta, l'app ricarica la skill, quindi il valore letto all'avvio resta
buono. (Il nome `paese` fa parte dell'API e resta così anche nella guida inglese.)

### Tema

Dopo `personal.ready()`, l'SDK imposta due variabili CSS e le aggiorna quando l'utente
cambia colore:

```css
button { background: var(--gp-accent); color: var(--gp-accent-ink); }
```

```js
personal.app.onThemeChange(({ accent, accentInk }) => { /* for charts and canvas */ });
```

### Indietro

La freccia nella barra della skill e il tasto Indietro di Android chiedono prima alla skill
di tornare alla sua pagina precedente. Restituisci `true` (o una promessa di `true`) se
l'hai fatto; `false` o niente se la skill è già alla sua prima pagina, e l'app torna alla
sua Home:

```js
personal.app.onBack(() => {
  if (page === "details") { showList(); return true; }
  return false;
});
```

- L'app aspetta circa mezzo secondo: senza risposta, o con una risposta più tarda, torna
  alla sua Home.
- Senza `onBack` l'SDK risponde subito «no»: Indietro porta alla Home dell'app, come prima.
- Un gestore alla volta: uno nuovo sostituisce il vecchio. `onBack` restituisce una funzione
  che lo toglie.
- Il bottone Home dell'app (in basso, o nella barra laterale su PC) non chiede mai nulla
  alla skill.

### Versioni precedenti dell'app

Impostazioni, paese, link, Indietro, `sinceLastFetch` e `image` sono arrivati dopo l'archivio
e la rete. Per funzionare anche con le versioni precedenti dell'app, controlla
`typeof personal.settings === "object"`, `typeof personal.app.paese === "function"`,
`typeof personal.app.openExternal === "function"`,
`typeof personal.app.onBack === "function"`,
`typeof personal.net.sinceLastFetch === "function"` e
`typeof personal.net.image === "function"` prima di usarli. Prima della 0.1.3 gli errori non
hanno `code`, e `net.pace` si ignora (il manifest si accetta lo stesso). Un'app più vecchia non chiede
mai Indietro: la freccia porta alla sua Home.

Le impostazioni `marks`, `minAppVersion` e `resetDataBelow` sono arrivate con la 0.1.4.
**Un'app prima della 0.1.4 ignora `minAppVersion` e `resetDataBelow`**: una skill che li usa
lì viene installata e aggiornata lo stesso, e non si azzera nulla. La ferma solo un manifest
che non sa leggere, come uno con un'impostazione `marks`: allora la skill non compare nel suo
catalogo e la versione installata resta. Se una versione nuova non deve girare su un'app più
vecchia, o sui dati delle versioni di prima, controlla all'avvio anche
`typeof personal.settings.setOptions === "function"`.

Dopo la 0.1.4 l'app rifiuta `*.` e i nomi di questa macchina o della rete di casa in
`net.allow` e `net.pace` (vedi sopra). Le app fino alla 0.1.4 li accettano ancora nel manifest
e li mettono nella regola della skill per immagini e media; le loro richieste con `net` vanno
già solo a indirizzi pubblici, dalla 0.1.3. Se una versione della tua skill non deve girare lì,
metti in `minAppVersion` una versione successiva.

Le app fino alla 0.1.4 leggono solo `index.json` e ignorano `index.signed.json`: per loro un
catalogo firmato è come gli altri.

Anche `settingsPages` e `page` sono arrivati con la 0.1.6. Un'app prima della 0.1.6 li ignora
e mostra tutte le voci in una pagina: una skill che li usa lì funziona lo stesso.

`scope` e `platformDefault` sono arrivati con la 0.1.6. Un'app prima della 0.1.6 li ignora, e
lì la voce è una voce normale. Per questo `scope` vuole `minAppVersion` 0.1.6: le app dalla
0.1.4 alla 0.1.5 non installano quella versione. Le app fino alla 0.1.3 ignorano anche
`minAppVersion`: per loro la voce è normale, si sincronizza ed entra nel backup.

`site`, `personal.site` e `personal.supports` sono arrivati con la 0.1.7. Un'app prima della
0.1.7 ignora `site` nel manifest; dalla 0.1.4 alla 0.1.6 non installa quella versione, per
`minAppVersion`. Le app fino alla 0.1.3 la installano: se la tua skill deve funzionare anche
lì, controlla `typeof personal.supports === "function"` prima di chiamarlo.

## Che cosa una skill non può fare, e perché

Una skill è codice scaricato da Internet, quindi l'app non si fida:

- **Gira in un riquadro isolato** (`<iframe sandbox="allow-scripts allow-forms">`, senza
  `allow-same-origin`): ha un'origine opaca tutta sua, non vede né cambia la pagina
  dell'app, non legge i dati delle altre skill, non ha `localStorage`, `IndexedDB` né
  cookie, e non può aprire finestre né far cambiare pagina all'app.
- **Non può collegarsi a nulla da sé, tranne per caricare immagini e media dagli host in
  `net.allow`.** I suoi file arrivano con una Content-Security-Policy costruita dal
  manifest: script, stili, caratteri e worker solo dalla cartella della skill e dall'SDK
  (sono ammessi gli script in linea e WebAssembly), immagini e media anche dagli host in
  `net.allow`, nessun'altra connessione, nessun riquadro, nessun plugin, nessun invio di
  moduli. Ogni altra richiesta di rete passa da `personal.net.fetch`, che il backend
  controlla. Una Content-Security-Policy non copre ogni canale di ogni motore web. L'app
  chiude quelli che conosce; una skill che usa un canale non dichiarato nel manifest ha un
  difetto, e quel canale può sparire con qualunque aggiornamento dell'app.
- **Ha solo ciò che il manifest ha dichiarato**: l'app controlla ogni richiesta sul
  manifest salvato quando l'utente ha installato la skill, non su ciò che la pagina dice
  mentre gira.
- **Non esegue i comandi dell'app.** I comandi dell'app che leggono o cambiano dati
  chiedono una chiave di sessione che riceve solo la pagina dell'app; una skill raggiunge il
  backend solo attraverso `window.personal`, a nome proprio.
- **Non ha accesso ai file del dispositivo**: vede solo un file che l'utente sceglie in un
  campo per i file della sua pagina. I backup li fa l'app, mai la skill.

## Sincronizzazione tra dispositivi

Personal sincronizzerà i dati delle skill tra i dispositivi dell'utente nella rete locale,
senza server. **Oggi la sincronizzazione c'è solo nella build di sviluppo dell'app, su
Linux**; la build di rilascio non ce l'ha ancora. Che cosa conta per chi scrive una skill:

- I dati di una skill passano da un dispositivo all'altro **solo se la skill è la stessa**:
  stesso `id`, stessa `version` e stesso catalogo di provenienza. Basta una differenza e
  non passa nulla, in nessuno dei due sensi, finché le versioni non tornano uguali. Una
  skill installata da una cartella locale non si sincronizza mai.
- **Una versione nuova ferma la sincronizzazione** tra due dispositivi con versioni
  diverse, finché non tornano uguali. Non cambiare `version` senza motivo; i dati scritti nel
  frattempo restano su ciascun dispositivo e passano quando le versioni tornano uguali.
- **Leggi i documenti con tolleranza**: uno può venire da una versione precedente (scritto
  prima di un aggiornamento) o da un altro dispositivo. Controlla i campi, non darli per
  scontati.
- **Un documento per elemento**: vince l'ultima modifica, documento per documento.
- L'utente può spegnere la sincronizzazione di una skill e riaccenderla tenendo i dati di
  un dispositivo: gli altri fanno un backup automatico e ricevono quei dati per intero. La
  skill vede solo che i suoi dati sono cambiati (gli avvisi di `storage`).

## Provare una skill prima di pubblicarla

Con un catalogo in una cartella locale:

1. Crea una cartella con dentro `skills/<id>/`, e copia `scripts/build-index.mjs` di questo
   repository nella sua `scripts/`.
2. Lancia `node scripts/build-index.mjs` in quella cartella.
3. In `personal-app`, avvia l'app con quella cartella (percorso assoluto):
   `PERSONAL_REGISTRY="<cartella del catalogo>" npm run tauri dev` (su Windows, in
   PowerShell: `$env:PERSONAL_REGISTRY="<cartella del catalogo>"; npm run tauri dev`). Più
   cartelle si separano con `;`. Senza la variabile, puoi invece aggiungere il percorso
   assoluto della cartella nelle Impostazioni.
4. Installa la skill dall'app e aprila.

Dopo ogni modifica ripeti il punto 2 e aumenta `version`: l'app propone «Aggiorna» e
controlla i file nuovi con il nuovo `index.json`.

Una cartella senza `index.signed.json` è un catalogo «non firmato»: tutto funziona, ma gli
aggiornamenti chiedono sempre. Quando la firmi, l'app fissa la chiave: da lì firma di nuovo
dopo ogni punto 2, altrimenti l'app continua a leggere l'ultimo indice firmato, e togliere
`index.signed.json` blocca la cartella. Una cartella di prova si firma con una chiave fatta
solo per le prove.

## Aggiornare una skill, e le regole di questo catalogo

Per aggiornare una skill: modifica i file, **aumenta `version`** nel manifest, rigenera
`index.json` e firmalo, nello stesso commit. Senza i nuovi `index.json` e `index.signed.json`
l'app non vede la versione nuova e rifiuta i file modificati.

Regole di questo catalogo:

- Una skill chiede solo i permessi che usa, e nel README spiega perché.
- Con il permesso `net`, in `net.allow` vanno solo gli host davvero necessari.
- Il README di ogni skill è in italiano: è il testo che l'app mostra.
- Quando aggiungi una skill, aggiungi una riga alla tabella in cima, nei due README.
- Prima di un commit, controlla con `git status --short --ignored skills/` che nella
  cartella non ci siano file fuori dal commit: lo script legge la cartella, e un file che
  non arriva su GitHub blocca l'installazione della skill.
- Il catalogo non usa i workflow di GitHub: `node scripts/build-index.mjs --check` si lancia
  a mano (Node 22 o successivo) prima di ogni commit e di nuovo dopo un merge, prima di
  spingere `main`. Se due rami hanno rigenerato `index.json`, dopo il merge va rigenerato
  ancora, non scelto tra le due versioni.
- Chi cura il catalogo firma `index.signed.json` come ultimo passo di ogni modifica a
  `index.json`, dopo la revisione e prima del merge; `node scripts/sign-index.mjs --check` si
  lancia insieme a `build-index.mjs --check`.
- Dopo un merge su `main`, l'app vede la modifica entro qualche minuto.

Come l'app installa una versione nuova (dalla 0.1.2, su Linux e Android): all'avvio, e quando
si chiude una skill, rilegge il catalogo. Una versione più alta si installa da sola, senza
chiedere, solo se arriva dallo stesso repository e non chiede nulla di più: gli stessi
`permissions`, `net.allow` uguale o più stretto, nulla di nuovo in `requires` e `provides`,
lo stesso `kind`; dalla 0.1.5, inoltre, solo da un catalogo con una firma valida («Firmare un
catalogo»). Ogni file si scarica e si controlla con `index.json` prima di toccare la
versione installata; se uno non corrisponde, resta la versione di prima. Una skill aperta non
si aggiorna mai, e i suoi dati non si toccano. Ogni altra versione nuova aspetta l'utente, che
la vede sull'icona della skill e nella skill, e gli si chiedono i permessi. L'utente può
spegnere gli aggiornamenti automatici nelle Impostazioni. Quindi una versione che chiede un
host o un permesso nuovo non arriva a nessuno senza il suo sì; tutto il resto di una versione
nuova arriva, da solo.

**Una versione per un'app più nuova** (`minAppVersion`, app 0.1.4): un'app più vecchia di
quella versione non la installa e non la aggiorna, né da sola né a mano; la scheda del
catalogo dice quale app serve, e la versione installata continua a funzionare.

**Una versione che azzera i dati** (`resetDataBelow`, app 0.1.4): usalo solo quando un
aggiornamento non può tenere i dati delle versioni di prima, invece di leggere anche la forma
vecchia. `"resetDataBelow": "1.2.0"` vuol dire: chi aggiorna da una versione sotto la 1.2.0
perde i dati della skill su quel dispositivo, tutti, impostazioni comprese; chi è alla 1.2.0 o
oltre li tiene. Così scatta una volta sola, anche per chi salta versioni, e può restare nel
manifest. Un aggiornamento così non è mai automatico: l'app chiede all'utente («<Skill>
<versione> azzera i suoi dati») e cancella solo dopo il suo sì, prima che la versione nuova si
apra; la pagina delle impostazioni della skill lo registra. Succede lo stesso quando la skill
si installa di nuovo sopra dati tenuti da una versione più vecchia. Vale per dispositivo, e non
arriva né ai backup né agli altri dispositivi: i dati nella forma vecchia possono tornare da
un backup fatto prima, o da un dispositivo non ancora aggiornato, quindi continua a
ricontrollare ciò che leggi (vedi «Archivio»). Dillo in `NOVITA.md`.

**Che cosa è cambiato** (app 0.1.3): una skill può tenere un `NOVITA.md` accanto al README, in
italiano come il README, scritto per chi usa la skill, con una sezione per versione:

```markdown
# Novità

## 1.2.0

### Cosa cambia per te
- …

## 1.1.9
…
```

Quando una skill si aggiorna da sola, l'app tiene le sezioni dopo la versione di prima fino a
quella nuova (al massimo 8 KB) e le mostra nelle impostazioni della skill, sotto
«Aggiornamenti», come testo semplice: niente immagini, niente link. Le versioni si confrontano
come numeri (`1.1.10` viene dopo `1.1.9`); una sezione il cui titolo non è una versione si
salta.

## Licenza

[Apache License 2.0](LICENSE). Copyright 2026 WCala.

I caratteri dentro le skill hanno la loro licenza, scritta accanto ai file (per esempio
`skills/lista-desideri/fonts/LICENZA.txt`).
