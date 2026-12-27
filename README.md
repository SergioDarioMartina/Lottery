# Lottery

Strumento per condurre un’estrazione in presenza, con un palco animato e un tabellone dei risultati. Funziona in italiano, anche senza Internet.

**Versione online:** [https://sergiodariomartina.github.io/Lottery/](https://sergiodariomartina.github.io/Lottery/)

In alternativa, apri `index.html` in un browser aggiornato oppure apri `http://localhost/Lottery/` con Apache avviato se la cartella è dentro `htdocs` di XAMPP.

## Preparazione

Usa **Scuro** e **Chiaro** in cima alla pagina per cambiare tema. Lottery ricorda la scelta nello stesso browser.

1. Indica il totale dei biglietti venduti, da 1 a 15.000, e il numero di premi.
2. Scrivi i premi in ordine dal primo all’ultimo, uno per riga. Lottery elimina le righe vuote e controlla che il conteggio corrisponda.
3. Inserisci, se necessario, i numeri da escludere, uno per riga. Il programma usa solo gli interi validi e conta ciascuna esclusione una volta. Segnala se i biglietti disponibili sono meno dei premi.
4. Se vuoi, personalizza il titolo e carica un logo PNG, JPEG o WebP fino a 5 MB. Il logo viene ridotto entro 60 × 60 pixel.

## Estrazione e recupero

- Apri il palco. Ogni clic su **Estrai biglietto** o sul biglietto seleziona un vincitore tra quelli ancora disponibili, dall’ultimo premio al primo.
- Mentre il biglietto scorre, il programma blocca i clic successivi. Usa **F2** o **Metti in pausa** per fermare l’estrazione tra un premio e l’altro. Puoi regolare l’audio dal pulsante in alto.
- Ogni vincitore viene salvato nel browser prima di animarlo. Per riprendere dopo una chiusura, torna allo stesso indirizzo con lo stesso browser e profilo, scegli **Recupera ultima estrazione** e poi **Riprendi**. Il tabellone include l’ultimo biglietto salvato, anche se la chiusura è avvenuta durante l’animazione. Il primo biglietto di una nuova estrazione sostituisce la sessione precedente.
- A estrazione conclusa trovi la **Lista premi** e la **Lista numerica** divisa in **matrici da 100** (solo per le fasce con almeno un biglietto vincente), con pulsante per stamparle o salvarle in PDF. Nella vista a matrici puoi anche attivare la **descrizione del premio** e usare **Scarica CSV per matrice** per esportare le colonne **Matrice**, **Biglietto**, **Premio** e **Descrizione**.
- Nel tabellone finale, **Cerca il tuo biglietto** dice se un numero ha vinto e mostra il premio assegnato. Segnala anche i numeri esclusi dall’estrazione.
- Nel tabellone finale, **Scarica CSV** esporta i risultati dal primo all’ultimo premio. Il file contiene le colonne **Premio**, **Biglietto** e **Descrizione**. Se Excel mostra tutto in una colonna, importa il file da **Dati → Da testo/CSV** e scegli **Punto e virgola** come delimitatore.

## Proiettore e backup

- Sul palco scegli **Modalità proiettore** per ingrandire il biglietto e il premio. Lottery attiva anche lo schermo intero quando il browser lo consente. Usa **Esci da proiettore** o **Esc** per rivedere il tabellone.
- Dopo il primo premio estratto, premi **Scarica backup** dal palco o dal riquadro **Estrazione salvata**. Il file JSON contiene premi, biglietti esclusi, risultati già estratti, titolo e logo.
- Per riprendere su un altro dispositivo, apri Lottery e scegli **Carica backup da file** nella schermata iniziale. Il palco si riapre in pausa se ci sono premi rimasti. Se nel browser esiste già una sessione diversa, Lottery chiede conferma prima di sostituirla.
- Il file rappresenta il momento in cui è stato scaricato. Scarica una copia aggiornata dopo ciascun premio se vuoi poter ripartire dallo stato più recente.

## Condizioni d’uso

Lottery è uno **strumento di estrazione**. L’organizzatore è responsabile di verificare le norme applicabili e di provvedere alle eventuali autorizzazioni, comunicazioni al Comune e agli altri adempimenti. **Da usare solo per eventi autorizzati.** Il programma è fornito senza garanzie.

## Sviluppo

Progetto sviluppato con il supporto di strumenti di AI (Google Antigravity e ChatGPT Codex).

Per eseguire i test automatici della logica di estrazione (`draw.js`, solo per sviluppo — non servono per usare il sito):

```bash
node --test
```
