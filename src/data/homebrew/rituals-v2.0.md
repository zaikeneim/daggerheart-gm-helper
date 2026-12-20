---
title: "Rituali di Dominio per Daggerheart"
subtitle: "Regola opzionale homebrew v2.0 — magia rituale legata ai Domini, verificata mediante simulazioni"
date: "15 novembre 2026"
lang: it
---

# RITUALI DI DOMINIO PER DAGGERHEART

**Edizione 2.0 — Regola opzionale homebrew, completa e pronta al tavolo**  
*Compatibilità: Daggerheart Manuale Base 1.2; espansione Hope & Fear (edizione italiana 2026), se in uso.*

> **Regola opzionale.** Tutto ciò che segue vale solo se il tavolo abilita l'opzione **Rituali di Dominio** in sessione zero. Senza l'opzione, la magia resta quella delle carte Dominio e dei privilegi di classe.

> **Stato della verifica.** Regole, tabelle, procedura e casi limite sono completi. Le probabilità sono state controllate con enumerazione esatta dei dadi e 1.600.000 simulazioni stocastiche. Non c'è stato un playtest con persone al tavolo: il gioco reale può far emergere problemi che un modello numerico non vede.

## CONSULTAZIONE RAPIDA — IL RITO IN DIECI PASSI

1. **Conoscenza:** il celebrante **conosce** il rituale (appreso o scoperto) e il rituale appartiene a **uno dei suoi Domini**.
2. **Intento:** descrivere effetto, bersagli, area, durata e posta in gioco. L'intento deve restare dentro quello del rituale conosciuto.
3. **Potenza:** fissata dal rituale. Minore, Media, Maggiore, Estrema = **Peso base 2, 3, 4, 5**.
4. **Area:** Individuale ×1; Piccola ×2; Grande ×3; Enorme ×4. `Peso = Peso base × area` (da 2 a 20).
5. **Catalizzatore:** uno solo, appropriato e raro, consumato: dimezza il Peso (per eccesso). Non tocca Difficoltà né Conti.
6. **Limite di canalizzazione:** il Peso non può superare il limite del Rango del celebrante (**6/8/10/12**), +1 per ogni co-celebrante (massimo +2). Oltre serve un **Ancoraggio** autorizzato dal GM.
7. **Costo:** `Stress = max(1, Peso / 4 arrotondato per eccesso)`. Lo paga il celebrante **da solo o insieme ai co-celebranti** che condividono il Dominio. Il celebrante paga almeno 1. Una sola volta per rito, 2 Speranze → −1 Stress, minimo 1.
8. **Preparazione:** fuori dal conflitto, descrivere i preparativi e passare al tiro. In conflitto, completare un **Conto di progresso 4/6/6/8** con azioni pertinenti. Se esiste una minaccia concreta, aggiungere un **Conto di conseguenze 4/6/6/8**.
9. **Attivazione:** un solo **Tiro Rituale** con Difficoltà **11/14/17/20**. I co-celebranti possono unirsi come Tiro d'Azione di Gruppo.
10. **Esito:** il successo realizza l'intento; la Paura porta complicazioni; il fallimento altera il rito in modo **catastrofico, ma proporzionato e annunciato prima**.

**Regola madre:** la magia rituale cambia la finzione. **Non** sostituisce la matematica delle carte Dominio, degli incantesimi, dei privilegi o delle trasformazioni.

---

# PARTE I — REGOLAMENTO

## 1. Portata e priorità delle regole

I Rituali di Dominio sono un sottosistema nuovo. Daggerheart non ha regole ufficiali per la magia rituale composta liberamente; questo testo non è un'errata e non riscrive carte Dominio, privilegi di classe o procedure di scenari pubblicati che usano la parola «rituale» (per esempio il rito di un PNG in un'avventura ufficiale resta una scena narrativa, gestita come da testo).

Ordine di precedenza: **sicurezza e accordi del tavolo → capacità ufficiali specifiche → questi Rituali per gli effetti liberi → giudizio narrativo del GM**. Pagare Stress non annulla i requisiti narrativi.

### Che cosa un Rituale non può fare

I Rituali **non** possono: infliggere danni direttamente; applicare o rimuovere condizioni meccaniche (Trattenuto, Vulnerabile, Nascosto e simili); aggiungere o togliere PF, Stress, Speranza, Paura, slot Armatura o altre risorse; riprodurre il beneficio **meccanico** di carte Dominio o privilegi; creare equipaggiamento o creature, o modificarne le statistiche in modo permanente; vincolare la volontà di una creatura al servizio del celebrante; annullare un effetto magico che le regole fanno contrastare con un incantesimo o un privilegio specifico.

Un cambiamento narrativo temporaneo resta possibile anche quando ricorda, nell'aspetto, una magia esistente. Levitare fino a una biblioteca sommersa può andare; ottenere per sempre il volo di una carta che non si possiede, no.

Un Rituale può causare **danno collaterale** quando l'evento fisico che produce è pericoloso (frana, incendio, crollo). Si gestisce come minaccia ambientale con le normali regole, non come attacco gratuito. Niente «apro un crepaccio sotto ogni nemico: 3 PF a testa».

Non si può spezzare un effetto unico in tanti micro-rituali per aggirare i limiti, né concatenare rituali per ottenere benefici permanenti. La durata si stabilisce prima del tiro (vedi §3).

## 2. Domini, tradizioni rituali e accesso

### Ogni Dominio ha la sua tradizione

Non esistono «scuole» separate dai Domini. Ogni Dominio di Daggerheart porta con sé una **tradizione rituale**: il tipo di cambiamento che quel Dominio sa imporre al mondo. Un personaggio può conoscere e celebrare solo rituali dei **propri** Domini, cioè dei due Domini della sua classe (più quelli ottenuti con il multiclasse).

Questo apre i rituali a **tutte** le classi: un Guerriero può celebrare un rito di Lama o di Osso, un Bardo un rito di Grazia o di Codice.

| Dominio | Tradizione | Che cosa può cambiare | Confine | Tratto se manca un Tratto da Incantatore |
|:--|:--|:--|:--|:--|
| **Arcano** (Arcana) | **Elementalismo** | Acqua, fuoco, aria, roccia, fenomeni atmosferici, energia magica grezza | Nessun danno diretto travestito da fenomeno | Istinto |
| **Lama** (Blade) | **Giuramento d'Acciaio** | Armi e la loro memoria, giuramenti di battaglia, duelli d'onore, consacrare un campo di scontro | Non migliora le statistiche delle armi | Forza o Presenza |
| **Osso** (Bone) | **Ossomanzia** | Corpo, istinto, sangue e ossa; leggere tracce, morti, branchi; resistere a fame, freddo, fatica in senso narrativo | Non dà PF, Evasione o azioni extra | Istinto o Agilità |
| **Codice** (Codex) | **Glifismo** | Sigilli, scritture, circuiti magici, oggetti incantati, spostare cose attraverso lo spazio | Non è onnipotente «perché è scritto» | Conoscenza |
| **Grazia** (Grace) | **Incantamento** | Illusioni, apparenze, emozioni, fascino, voci e parole che arrivano lontano | Non obbliga una creatura ad agire contro sé stessa | Presenza |
| **Mezzanotte** (Midnight) | **Umbromanzia** | Ombre, segreti, sonno, sogni, occultare luoghi, maledizioni narrative | Non applica la condizione Nascosto né maledizioni meccaniche | Finezza o Istinto |
| **Saggezza** (Sage) | **Verdemanzia** | Animali, piante, stagioni, sensi animali, placare o richiamare creature selvatiche | Non acquisisce statistiche da creature | Istinto |
| **Splendore** (Splendor) | **Vitalismo** | Vita e morte, malattie narrative, spiriti dei defunti, purificare luoghi e acque | Non cura PF, non resuscita (vedi Caso I) | Presenza o Conoscenza |
| **Valore** (Valor) | **Baluardo** | Barriere, protezione di luoghi e persone, giuramenti di difesa, resistere a catastrofi | Non dà slot Armatura né riduzione del danno | Forza o Presenza |
| **Terrore** (Dread, solo con l'espansione) | **Disfacimento** | Decadimento, paura, rovina, tempo che corrode | Non tocca la riserva di Paura del GM | Da concordare |

I nomi italiani dei Domini seguono l'uso comune; tra parentesi il nome inglese per evitare ambiguità con la traduzione che usate. La riga **Terrore** è facoltativa: il tema va allineato al testo ufficiale dell'espansione, che qui non riproduciamo.

**Quando un intento tocca due Domini** (una barriera di fuoco: Arcano o Valore?), il GM sceglie quello in cui l'effetto è **principale**. Se il celebrante ha entrambi i Domini, sceglie lui. I co-celebranti devono avere il Dominio scelto.

### Il Tiro Rituale e il tratto usato

Il tiro finale è un **Tiro Rituale**, cioè un tiro d'azione con i Dadi Dualità:

- chi ha un **Tratto da Incantatore** lo usa sempre (il Tiro Rituale è allora anche un Tiro Incantesimo, e i privilegi che lo modificano si applicano normalmente);
- chi non ce l'ha usa il tratto indicato dalla tradizione, scelto **una volta** quando impara il rituale e annotato sulla scheda.

### Imparare e scoprire i rituali

Un rituale è un **sapere specifico**, non un permesso generico. Si annota sulla scheda così: *nome, Dominio, Potenza, intento, tratto, catalizzatore noto (se esiste)*.

**Alla creazione del personaggio** (o quando si abilita l'opzione), ogni PG conosce **un rituale** Minore o Medio di uno dei suoi Domini, inventato insieme al GM e legato al background.

**Scoperta.** I rituali si trovano nella storia: un grimorio, un maestro, un altare, uno spirito che insegna in cambio di qualcosa, un'iscrizione da decifrare. Il GM decide quali rituali esistono nel mondo; i giocatori possono proporre di cercarne uno.

**Apprendimento.** Trovare un rituale non basta: bisogna farlo proprio. Si usa la mossa di riposo lungo **Lavorare a un Progetto**, con un conto alla rovescia di progetto pari a **1 / 2 / 3 / 4** per Potenza Minore / Media / Maggiore / Estrema. Il GM può ridurlo se c'è un insegnante presente, o concedere il rituale subito come ricompensa eccezionale.

**Intuizione di Rango.** Quando un PG raggiunge i livelli **2, 5 e 8**, può imparare un rituale dei propri Domini senza averlo trovato, se sa spiegare nella finzione da dove arriva (un sogno, un'esperienza vissuta, un ricordo d'infanzia).

Non c'è un numero massimo di rituali conosciuti: il freno è il tempo di studio e ciò che il mondo offre.

**Adattare un rituale conosciuto.** La **Potenza** è fissata dal rituale. **Area, bersagli e dettagli** si scelgono al momento, purché l'intento resti lo stesso. «Occhi del Corvo» può diventare «occhi del lupo»; non può diventare «leggere i pensieri del cacciatore». I rituali **improvvisati** non esistono: ciò che non si conosce, non si celebra.

## 3. Potenza, area e Peso

### Potenza

| Potenza | Peso base | Esempi d'intento | Durata tipica | Conto di progresso in conflitto |
|:--|--:|:--|:--|--:|
| **Minore** | 2 | Luci e segnali, chiudere o aprire un passaggio, rompere un oggetto fragile, percepire un'emozione | Un istante o una scena | 4 |
| **Media** | 3 | Illusioni, curare un male **narrativo**, rintracciare qualcosa, sigillare una stanza | Una scena | 6 |
| **Maggiore** | 4 | Ascoltare i pensieri superficiali, cambiare il tempo atmosferico locale, spezzare una maledizione narrativa | Fino a un giorno | 6 |
| **Estrema** | 5 | Opporsi a un'entità divina, impedire una catastrofe, trasformare un luogo | Fino a una settimana | 8 |

La durata tipica è un riferimento, non un automatismo: un rito Estremo che devia una valanga dura il tempo della valanga.

### Area

| Area | Moltiplicatore | Esempi |
|:--|--:|:--|
| Individuale | ×1 | Una persona, una porta, un albero, un'arma |
| Piccola | ×2 | Un piccolo gruppo, una stanza, una capanna, una creatura grande |
| Grande | ×3 | Una folla, un boschetto, una casa, una creatura gigantesca |
| Enorme | ×4 | Una fortezza, un lago, una montagna, un villaggio |

**Area non è distanza.** Agire su una persona dall'altra parte del mondo può richiedere un oggetto personale o un tiro di ricerca, ma resta area Individuale. Il GM sceglie l'area che corrisponde alla **dimensione complessiva dell'effetto**, senza spezzettare un bersaglio unico.

### Peso

```text
Peso = Peso base (2/3/4/5) × moltiplicatore d'area (1/2/3/4)
Peso con catalizzatore = Peso / 2, arrotondato per eccesso
```

Il Peso **non è una risorsa** e non si spende: misura quanto il rito tira sulla trama del mondo. Serve a due cose sole, il limite di canalizzazione e il costo in Stress.

## 4. Limite di canalizzazione

Senza un freno, un PG di livello 1 con sei caselle di Stress potrebbe proteggere una fortezza intera. Il limite lega la scala dei rituali alla crescita del personaggio.

| Rango Daggerheart | Livelli | Peso massimo canalizzabile |
|:--|:--|--:|
| **Rango 1** | 1 | **6** |
| **Rango 2** | 2–4 | **8** |
| **Rango 3** | 5–7 | **10** |
| **Rango 4** | 8–10 | **12** |

**Coro.** Ogni co-celebrante (§5) aggiunge **+1** al limite del celebrante, fino a **+2** in totale. È l'unico modo in cui il gruppo allarga la scala del rito; più persone oltre la seconda aiutano a pagare, non a canalizzare di più.

Un rito oltre il limite **non può cominciare**. Lo si supera solo con un **Ancoraggio**: un luogo di potere, un patto con uno spirito, un congegno antico, un'impresa preparatoria importante. L'Ancoraggio vale **per quel singolo rito** e per un margine concordato; non riduce Stress, Difficoltà o tempi; non si compra e non arriva in automatico con i livelli.

*Nota di progetto:* questi quattro numeri sono una scelta di bilanciamento homebrew, non regole ufficiali.

## 5. Costo: Stress, rito di gruppo, Speranza

```text
Stress_totale = max(1, ceil(Peso / 4))
Con 2 Speranze (una volta per rito): Stress_totale = max(1, Stress_totale − 1)
Il celebrante paga almeno 1 Stress; il resto si divide fra i co-celebranti.
```

### Tabella dei costi (Peso / Stress)

| Potenza \ Area | Individuale ×1 | Piccola ×2 | Grande ×3 | Enorme ×4 |
|:--|--:|--:|--:|--:|
| **Minore** | 2 / 1 | 4 / 1 | 6 / 2 | 8 / 2 |
| **Media** | 3 / 1 | 6 / 2 | 9 / 3 | 12 / 3 |
| **Maggiore** | 4 / 1 | 8 / 2 | 12 / 3 | 16 / 4 |
| **Estrema** | 5 / 2 | 10 / 3 | 15 / 4 | 20 / 5 |

### Stessa tabella con un catalizzatore consumato

| Potenza \ Area | Individuale ×1 | Piccola ×2 | Grande ×3 | Enorme ×4 |
|:--|--:|--:|--:|--:|
| **Minore** | 1 / 1 | 2 / 1 | 3 / 1 | 4 / 1 |
| **Media** | 2 / 1 | 3 / 1 | 5 / 2 | 6 / 2 |
| **Maggiore** | 2 / 1 | 4 / 1 | 6 / 2 | 8 / 2 |
| **Estrema** | 3 / 1 | 5 / 2 | 8 / 2 | 10 / 3 |

*I costi sono prima dell'eventuale riduzione con 2 Speranze.*

### Celebrare da soli o in gruppo

Il **celebrante** conosce il rituale, guida il rito e fa il Tiro Rituale. Può celebrare da solo, pagando tutto lo Stress.

Un **co-celebrante** è un altro PG che possiede **lo stesso Dominio** del rituale. Non deve conoscere il rituale: segue la guida del celebrante. Ogni co-celebrante:

- paga **almeno 1 Stress** del costo totale (chi non paga non è co-celebrante);
- aggiunge +1 al limite di canalizzazione (massimo +2 complessivo, §4);
- può partecipare al Tiro Rituale come Tiro d'Azione di Gruppo (§6).

Il gruppo decide come dividere lo Stress, rispettando i minimi: celebrante almeno 1, ogni co-celebrante almeno 1. Se lo Stress totale è inferiore al numero di partecipanti, alcuni non potranno essere co-celebranti (un rito da 2 Stress ammette al massimo un co-celebrante).

I PG **senza** quel Dominio possono comunque aiutare: azioni di preparazione, Aiutare un Alleato, difesa del cerchio. Non pagano Stress e non allargano il limite.

**Speranza.** Una volta per rito, un qualsiasi partecipante può spendere 2 Speranze per ridurre lo Stress totale di 1, mai sotto 1. La spesa non dà Paura al GM e non cambia l'esito dei dadi.

**Niente Stress, niente rito.** Il costo è volontario: non si può usare la regola che converte lo Stress in eccesso in PF. Chi non ha caselle libere sufficienti non può pagare la sua quota. Chi segna la sua ultima casella diventa Vulnerabile, come da regole base.

**Momento del pagamento.** Al termine della preparazione, **subito prima** del Tiro Rituale. Se il tiro fallisce, lo Stress resta segnato. Se il rito diventa impossibile **prima** del pagamento, non si paga (ciò che si è speso nelle azioni di preparazione resta speso). La Speranza ottenuta col tiro finale non può essere anticipata per pagarne il costo.

### Catalizzatori

Un catalizzatore è un ingrediente **raro, specifico per l'effetto, trovato nella storia**. Ne vale uno per rito, si consuma, dimezza il Peso prima di controllare il limite e calcolare lo Stress. Due catalizzatori non dimezzano due volte.

Esempi per tradizione: piuma di un rapace che ha visto nascere una montagna (Verdemanzia); sabbia rubata a una clessidra che non scorre (Disfacimento); vetro fuso da un fulmine evocato (Elementalismo); la lama spezzata in un duello d'onore (Giuramento d'Acciaio); vertebra di una bestia apex (Ossomanzia); inchiostro di un sigillo infranto (Glifismo); una lacrima di gioia sincera (Incantamento); l'ombra di una persona, ceduta di sua volontà (Umbromanzia); acqua della prima pioggia dopo una pestilenza (Vitalismo); una pietra delle mura di una città mai caduta (Baluardo).

Se un catalizzatore non abbassa lo Stress e non serve a stare sotto il limite, il GM lo dice prima: i PG possono tenerlo per un'occasione migliore.

## 6. Il Tiro Rituale

| Potenza | Difficoltà |
|:--|--:|
| Minore | **11** |
| Media | **14** |
| Maggiore | **17** |
| Estrema | **20** |

La Difficoltà misura la **Potenza**, non l'area: l'area è già nel Peso, nel limite e nello Stress. Alzarla anche per l'area conterebbe due volte la stessa cosa.

Valgono le normali opzioni: Esperienze pertinenti (1 Speranza), Aiutare un Alleato (1 Speranza, d6 di vantaggio), capacità ufficiali applicabili. Nessun bonus gratuito «di preparazione».

**Tiro d'Azione di Gruppo.** Se ci sono co-celebranti, il tavolo può risolvere l'attivazione come Tiro d'Azione di Gruppo secondo le regole base: il celebrante guida e tira, ogni co-celebrante descrive il proprio contributo e fa un tiro di reazione; ogni successo dà +1 al tiro del celebrante, ogni fallimento −1. È una scelta: offre un bonus medio modesto (vedi §15) in cambio del rischio di un malus, e coinvolge tutti nel momento clou. In alternativa i co-celebranti possono Aiutare un Alleato.

| Esito | Effetto del rito | Valuta e conseguenze |
|:--|:--|:--|
| **Critico** (dadi uguali) | Riesce anche sotto la Difficoltà | +1 Speranza e si libera 1 Stress, come da regole base; il GM può descrivere una manifestazione memorabile, senza benefici numerici in più |
| **Successo con Speranza** | Riesce come dichiarato | +1 Speranza |
| **Successo con Paura** | Riesce come dichiarato | Il GM prende 1 Paura e introduce una complicazione **separata** dall'effetto riuscito |
| **Fallimento con Speranza** | Il rito si altera in modo catastrofico | +1 Speranza; il giocatore sceglie fra **due catastrofi coerenti** annunciate dal GM, senza trasformare il fallimento in successo |
| **Fallimento con Paura** | Il rito si altera in modo catastrofico | Il GM prende 1 Paura e sceglie la catastrofe |

**Catastrofe non significa fine del mondo.** Il risultato prende una piega negativa e incisiva, all'altezza della Potenza. Il GM indica **prima del pagamento** che tipo di rischio c'è. Si voleva calmare uno spirito e lo si offende; si voleva deviare la valanga e la forza deviata abbatte il ponte che era l'unica via di fuga. La catastrofe nasce dalla magia, non è una punizione per il dado basso.

Il GM **non deve spendere** Paura per la complicazione di un Successo con Paura: è già prevista dall'esito. La Paura ottenuta resta disponibile per le normali mosse. Nessun tiro genera Paura due volte solo perché è rituale.

## 7. Preparazione durante il conflitto

**Fase A — dichiarazione.** Celebrare è l'obiettivo del celebrante, non un attacco. Serve una situazione che lo renda credibile, non un turno gratuito. Il **primo tiro di preparazione** può avvenire nella stessa azione in cui si dichiara il rito.

**Fase B — progresso.** Si crea un Conto di progresso da **4, 6, 6 o 8** (per Potenza), che scende verso 0. Ogni partecipante propone un'azione **sensata e diversa**: tracciare il cerchio, recitare, tenere a bada un vento arcano, proteggere i simboli dalle guardie. Il GM sceglie tratto e Difficoltà della singola azione; **13** è il riferimento per una preparazione impegnativa, non un valore obbligato. I tiri fatti per altri scopi non fanno avanzare il Conto.

**Fase C — conseguenze.** Solo se c'è una minaccia viva o un limite di tempo concreto si aggiunge un **secondo** Conto da 4/6/6/8. Quando arriva a 0 accade l'evento annunciato (arrivano rinforzi, cede un sigillo, il pavimento crolla). **Non cancella** il rito né il progresso fatto. Se la scena lo permette, il Conto riparte dal valore iniziale con una nuova conseguenza plausibile. L'evento impedisce di continuare solo se la finzione rende davvero impossibile andare avanti.

**Fase D — esiti dei tiri di preparazione** (Conti dinamici, Manuale Base Daggerheart):

| Risultato del tiro | Progresso: caselle | Conseguenze: caselle |
|:--|--:|--:|
| Critico | 3 | 0 |
| Successo con Speranza | 2 | 0 |
| Successo con Paura | 1 | 1 |
| Fallimento con Speranza | 0 | 2 |
| Fallimento con Paura | 0 | 3 |

Se i due Conti arrivano a 0 nello stesso tiro, accadono entrambe le cose: il progresso è completo e la conseguenza scatta.

**Fase E — attivazione.** A preparazione finita, **solo il celebrante**, con una **successiva** azione significativa, raccoglie lo Stress dei partecipanti ed esegue il Tiro Rituale. Non è un'azione bonus. I co-celebranti devono essere in condizione di partecipare in quel momento: chi è stato allontanato o è fuori combattimento non può pagare. Se il celebrante viene interrotto prima, il progresso resta quanto la finzione consente; ricostruire un sigillo distrutto può chiedere un nuovo approccio o un nuovo Conto.

### Fuori dal conflitto

Si descrivono formule, gesti, luogo e preparativi, si chiariscono rischi e costi, si paga lo Stress e si fa **un solo Tiro Rituale**. Nessun Conto da 8 per aprire una porta: i Conti servono quando tempo e pressione rendono le scelte interessanti. Se non si trova nessuna conseguenza plausibile, forse non serve un rituale ma basta la finzione; oppure il GM rende esplicito il prezzo della magia.

## 8. Contraccolpo fisico

Lo Stress non è danno e il Peso non si converte in PF. Le Soglie di Danno servono solo quando la catastrofe **colpisce fisicamente** chi celebra, e la finzione lo giustifica.

| Potenza | Contraccolpo possibile | Trattamento |
|:--|:--|:--|
| Minore | Danno **Minore** | 1 PF secondo le soglie normali |
| Media | Danno **Maggiore** | 2 PF se il danno non viene ridotto |
| Maggiore | Danno **Grave** | 3 PF se il danno non viene ridotto |
| Estrema | Danno **Grave** più una conseguenza rilevante di scena | 3 PF se il danno non viene ridotto; mai «danno massiccio» automatico |

Il GM non cancella PF direttamente: assegna un danno in arrivo che raggiunga la soglia giusta **di quel PG**, poi si applicano armatura e regole standard. In un rito di gruppo il contraccolpo colpisce chi la finzione indica (di solito il celebrante, a volte chi teneva il punto debole del cerchio), **non** tutti i partecipanti in automatico. Se la catastrofe colpisce un luogo o un oggetto, si usano le regole dell'Ambiente.

**Una sola conseguenza significativa per catastrofe**, salvo una posta più articolata annunciata prima. Niente «3 PF + due condizioni + tre Paure» senza una fonte di regole indipendente.

## 9. Ancoraggi, aiuti, riposi e nuovi tentativi

- **Catalizzatore**: dimezza il Peso una volta e si consuma; non dà vantaggio ai dadi.
- **Ancoraggio**: supera **solo** il limite di canalizzazione; si trova e si attiva nella storia; non dimezza il Peso.
- **Aiutare un Alleato**: 1 Speranza per un d6 di vantaggio sul Tiro Rituale, se l'aiuto è credibile. Non serve avere il Dominio.
- **Esperienza pertinente**: 1 Speranza, come sempre. Esperienze troppo generiche («sono un arcimago») non valgono per ogni rito.
- **Vantaggi multipli**: seguono le regole base, non si sommano in automatico.
- **Riposi**: lo Stress si recupera solo con le mosse di riposo. Riposo breve: liberare Stress recupera 1d4 + Rango; riposo lungo: una mossa libera tutto lo Stress. Il GM guadagna Paura per i riposi come da manuale. Nessun recupero rituale extra.
- **Ritentare**: dopo un fallimento non si ripete lo stesso rito identico. Serve un cambiamento concreto nella finzione: bersaglio, preparazione, catalizzatore, luogo, alleati, minaccia. Non è un «una volta al giorno»; impedisce di tirare finché esce un critico.

## 10. Compatibilità con l'espansione Hope & Fear

Le caratteristiche dell'espansione restano valide come scritte.

**Strega.** I suoi privilegi (Comunione, Maledizione, talismani, capacità lunari) sono indipendenti dai rituali. Un rito di Umbromanzia o Vitalismo **non** replica la Maledizione della Strega né aumenta i suoi bersagli. La Strega celebra i rituali dei **suoi due Domini**, come ogni altra classe.

**Warlock.** Celebra i rituali dei suoi Domini. Il Dado del Patrono si applica al Tiro Rituale **solo** se l'intento rientra nella sfera d'influenza del Patrono e il giocatore spende il Favore richiesto. I Favori non pagano lo Stress del rito, salvo un privilegio ufficiale che lo dica in modo esplicito. Le azioni di preparazione non generano Favori fuori dalle regole scritte.

**Dominio del Terrore.** Si applica la tradizione del Disfacimento (§2), se il tavolo la adotta. Non è un secondo portafoglio di Paura e non tocca quello del GM; gli incantesimi del Terrore seguono il loro testo.

**Nuove origini e trasformazioni.** Non aggirano i limiti dei rituali, salvo privilegi espliciti. Cambiare forma nella finzione non dà i vantaggi meccanici di una trasformazione.

---

# PARTE II — ESEMPI

## 11. Dieci rituali, uno per tradizione

Sono rituali **di esempio**, pensati per mettere alla prova i confini del sistema. Il GM può inserirli nel mondo come rituali da scoprire.

| Rituale | Dominio / Tradizione | Potenza / Area | Peso; Stress; DC | Intento | Catastrofe plausibile |
|:--|:--|:--|:--|:--|:--|
| **Respiro della Tempesta Ferma** | Arcano / Elementalismo | Maggiore / Grande | 12; 3; 17 | Calmare o deviare una tempesta su una valle per un giorno | La tempesta si sposta sul villaggio vicino |
| **Lama che Ricorda** | Lama / Giuramento d'Acciaio | Minore / Individuale | 2; 1; 11 | Vedere l'ultimo scontro di un'arma e chi la impugnava | Il celebrante rivive il dolore dell'ultima vittima (contraccolpo Minore) |
| **Leggere le Ossa** | Osso / Ossomanzia | Media / Individuale | 3; 1; 14 | Capire da una carcassa che cosa l'ha uccisa e dove andava il branco | Le ossa mentono; l'odore del rito richiama i predatori |
| **Sigillo della Soglia** | Codice / Glifismo | Media / Piccola | 6; 2; 14 | Una stanza non si apre senza spezzare il sigillo, per una scena | Il sigillo chiude dentro anche i PG, o si lega al sangue del celebrante |
| **Volto Prestato** | Grazia / Incantamento | Media / Individuale | 3; 1; 14 | Assumere l'aspetto di un'altra persona per una scena | Il volto è quello di qualcuno ricercato |
| **Sussurro del Sonno** | Mezzanotte / Umbromanzia | Maggiore / Grande | 12; 3; 17 | Far dormire profondamente un accampamento fuori dal combattimento | Incubi condivisi rivelano i nomi dei PG ai dormienti |
| **Occhi del Corvo** | Saggezza / Verdemanzia | Minore / Individuale | 2; 1; 11 | Vedere per qualche istante attraverso gli occhi di un animale | L'animale fugge e segnala la presenza del celebrante |
| **Purificare la Fonte** | Splendore / Vitalismo | Media / Grande | 9; 3; 14 | Liberare un pozzo da una malattia che ammala il villaggio | Il male passa al celebrante, o la fonte si secca |
| **Muro contro la Valanga** | Valore / Baluardo | Estrema / Enorme | 20; 5; 20 | Fermare una valanga davanti a un castello | La protezione si deforma e scarica la forza su un altro punto vulnerabile |
| **Ruggine del Tempo** | Terrore / Disfacimento | Maggiore / Individuale | 4; 1; 17 | Far invecchiare di secoli una grata o una serratura | Invecchia anche la mano del celebrante, o la volta sopra la grata |

### Limiti in pratica

- **Respiro della Tempesta Ferma** (12) e **Sussurro del Sonno** (12): da soli richiedono Rango 4. Al Rango 3 bastano due co-celebranti (10 + 2), oppure un catalizzatore (6) già dal Rango 1.
- **Purificare la Fonte** (9): Rango 3 da solo; Rango 2 con un co-celebrante (8 + 1); con catalizzatore (5) anche al Rango 1.
- **Muro contro la Valanga** (20): oltre ogni limite senza Ancoraggio. Con catalizzatore scende a 10 e 3 Stress: possibile per un celebrante di Rango 3, o di Rango 2 con due co-celebranti di Valore (8 + 2). Con 2 Speranze il costo scende a 2 Stress, mai a successo automatico.
- **Sigillo della Soglia** (6) rientra nel limite già al Rango 1.

## 12. Esempio narrato: rito di gruppo in conflitto

Tre PG di livello 3 (Rango 2, limite 8):

- **Serafino** (Splendore e Valore), celebrante; conosce il rituale di Baluardo **Cerchio dei Giuramenti**: impedire a una creatura di attraversare un cerchio consacrato per una scena.
- **Guardiano** (Valore e Lama), co-celebrante: condivide il Dominio Valore.
- **Ranger** (Osso e Saggezza): non ha Valore, può aiutare ma non pagare.

Il demone sta per uscire da una cripta. Il Serafino vuole chiudere l'uscita con un cerchio largo quanto la sala: **Maggiore, Piccola** = Peso 8, **2 Stress**, DC 17. Il limite è 8 (+1 dal Guardiano = 9): ci sta. Il GM crea un Conto di progresso **6** e, siccome il demone sta già graffiando il cerchio, un Conto di conseguenze **6**. Annuncia i rischi: se il rito fallisce, il cerchio può intrappolare i PG con il demone, oppure respingere il demone verso il villaggio sopra la cripta. Preparazione a DC 13.

- Il Guardiano pianta lo scudo sulla soglia: **Successo con Speranza**. Progresso 6→4. Guadagna 1 Speranza.
- Il Ranger sparge ossa di lupo lungo il cerchio per confondere l'olfatto del demone: **Successo con Paura**. Progresso 4→3; conseguenze 6→5; il GM prende 1 Paura.
- Il Guardiano recita il suo giuramento: **Fallimento con Speranza**. Progresso fermo; conseguenze 5→3. Il GM descrive una crepa che si allarga.
- Il Serafino traccia l'ultimo sigillo: **Critico**. Progresso 3→0. Il rito è pronto, **ma non si attiva da solo**.

Alla sua azione successiva il Serafino attiva. Lo Stress (2) si divide: **1 al Serafino, 1 al Guardiano**. Il tavolo sceglie il Tiro d'Azione di Gruppo: il Guardiano fa un tiro di reazione e lo supera, +1 al Serafino. Il Ranger spende 1 Speranza per Aiutare (d6). Si tira una sola volta contro DC 17.

**Se il Conto di conseguenze fosse arrivato a 0:** il demone avrebbe spezzato un sigillo e creato un problema immediato, ma le caselle di progresso già ottenute sarebbero rimaste.

## 13. Scheda del rito

```text
Rituale (nome) e intento:
Dominio / tradizione:            Celebrante:            Tratto del tiro:
Co-celebranti (stesso Dominio):
Potenza [Minore 2 / Media 3 / Maggiore 4 / Estrema 5]:
Area [Individuale ×1 / Piccola ×2 / Grande ×3 / Enorme ×4]:
Peso = ____ × ____ = ____
Catalizzatore? [no / sì: nome, consumato]     Peso finale: ____
Limite: Rango ____ (6/8/10/12) + Coro ____ (max +2) = ____
Ancoraggio (solo se serve): ____
Stress totale: ____  [−1 con 2 Speranze, minimo 1]
Divisione: celebrante ____ (≥1) | co-celebranti ____ (≥1 ciascuno)
Difficoltà: ____      Tiro d'Azione di Gruppo? [sì / no]
Conflitto? Conto progresso: ____   Conto conseguenze (se concreto): ____
Evento allo scadere del Conto conseguenze:
Successo con Paura: complicazione possibile:
Fallimento: catastrofe A / catastrofe B:
Contraccolpo fisico (solo se la finzione lo giustifica): ____
```

---

# PARTE III — ANALISI MATEMATICA E CASI LIMITE

## 14. Come sono stati fatti i test

Sono **test al computer, non sessioni con giocatori**. Le probabilità del tiro finale sono calcolate per enumerazione esatta delle 144 coppie di d12 (e dei 6 valori del d6 di vantaggio, quando presente). La preparazione è stata simulata: **16 condizioni × 100.000 prove** (4 Potenze × 4 profili), seme casuale **20261025**. Ogni prova tira le azioni di preparazione a DC 13 fino a completare il Conto, aggiorna il Conto di conseguenze con i valori dei Conti dinamici (che riparte dopo ogni incidente senza cancellare il progresso), poi esegue il tiro finale.

I profili sono **modelli di bonus totale**, non personaggi del manuale:

| Profilo | Bonus preparazione | Bonus finale | Vantaggio finale |
|:--|--:|--:|:--|
| Principiante | +2 | +2 | no |
| Intermedio | +4 | +4 | no |
| Veterano | +6 | +6 | no |
| Preparato e aiutato | +4 | +7 | 1d6 |

Il modello di costo (Peso e Stress) è deterministico ed è stato verificato su tutte le 32 combinazioni delle due tabelle del §5.

### Probabilità esatte del Tiro Rituale (critici inclusi)

| Potenza / DC | Bonus +2 | +4 | +6 | +8 | +7 con d6 |
|:--|--:|--:|--:|--:|--:|
| Minore / 11 | 83,3% | 91,7% | 97,2% | 100% | 100% |
| Media / 14 | 65,3% | 77,8% | 87,5% | 94,4% | 98,4% |
| Maggiore / 17 | 43,1% | 58,3% | 72,2% | 83,3% | 92,1% |
| Estrema / 20 | 25,0% | 36,1% | 50,0% | 65,3% | 79,6% |

Il critico (dadi uguali) esce con probabilità **12/144 = 8,33%** e vince sempre.

### Tiro d'Azione di Gruppo

Celebrante a +4; ogni co-celebrante fa un tiro di reazione a +2 contro 13 (circa 72% di successo); +1 per ogni successo, −1 per ogni fallimento.

| Potenza / DC | Solo celebrante | + 1 co-celebrante | + 2 co-celebranti |
|:--|--:|--:|--:|
| Minore / 11 | 91,7% | 92,5% | 93,9% |
| Media / 14 | 77,8% | 80,2% | 81,9% |
| Maggiore / 17 | 58,3% | 61,0% | 64,4% |
| Estrema / 20 | 36,1% | 39,6% | 42,5% |

Il guadagno medio è modesto (da +1 a +6 punti percentuali). È voluto: il vero vantaggio del gruppo è dividere lo Stress e allargare il limite, non rendere il tiro sicuro. Con co-celebranti meno abili del +2 il Tiro di Gruppo può peggiorare la probabilità; in quel caso conviene Aiutare un Alleato.

### Risultati delle simulazioni di preparazione

| Potenza | Profilo | Azioni medie di preparazione | ≥1 incidente in preparazione | Successo finale | Paura generata in media* |
|:--|:--|--:|--:|--:|--:|
| Minore | Principiante | 3,70 | 44,2% | 83,5% | 2,16 |
| Minore | Veterano | 2,96 | 17,1% | 97,2% | 1,81 |
| Media | Principiante | 5,36 | 41,8% | 65,4% | 2,91 |
| Media | Veterano | 4,30 | 10,8% | 87,5% | 2,44 |
| Maggiore | Principiante | 5,36 | 41,8% | 43,0% | 2,91 |
| Maggiore | Veterano | 4,30 | 10,7% | 72,3% | 2,43 |
| Estrema | Principiante | 7,02 | 40,4% | 25,0% | 3,68 |
| Estrema | Veterano | 5,63 | 6,9% | 49,9% | 3,04 |
| Estrema | Preparato e aiutato | 6,15 | 19,6% | 79,7% | 3,27 |

*Punti di Paura prodotti dai risultati con Paura nell'intero processo, non quanti restano nella riserva del GM (tetto 12, spese, altre azioni escluse). Valori validi **quando** c'è un Conto di conseguenze; fuori dal conflitto questa frequenza di incidenti non si applica.*

### Economia dello Stress di gruppo

Dividere lo Stress cambia molto il peso del rito per la singola persona:

| Rito | Stress totale | Da solo | Con 1 co-celebrante | Con 2 co-celebranti |
|:--|--:|:--|:--|:--|
| Media / Grande (9) | 3 | 3 | 2 + 1 | 1 + 1 + 1 |
| Maggiore / Grande (12) | 3 | 3 | 2 + 1 | 1 + 1 + 1 |
| Estrema / Enorme con catalizzatore (10) | 3 | 3 | 2 + 1 | 1 + 1 + 1 |
| Estrema / Enorme senza catalizzatore (20, con Ancoraggio) | 5 | 5 | 4 + 1 o 3 + 2 | fino a 2 + 2 + 1 |

Il freno vero diventa quindi il **limite di canalizzazione**, non lo Stress. Per questo il Coro è tetto a +2.

## 15. Casi limite

**Caso A — tre PG di livello 1 vogliono proteggere un castello.** Muro contro la Valanga pesa 20, con catalizzatore 10. Limite: 6 + 2 (Coro) = 8. **Impossibile** senza Ancoraggio, anche dividendo lo Stress. Al Rango 2 il gruppo arriva a 10: diventa possibile, ma solo con catalizzatore e due co-celebranti di Valore.

**Caso B — cinque PG con lo stesso Dominio.** Il Coro si ferma a +2. Gli altri due possono pagare Stress solo se ne avanza (ognuno almeno 1) e aiutare con azioni e Speranza. Nessun fattore «× numero di PG».

**Caso C — celebrante con lo Stress pieno.** Non può celebrare: deve pagare almeno 1. Serve un riposo, oppure un altro PG che conosca il rituale. Un co-celebrante con lo Stress pieno semplicemente non partecipa.

**Caso D — 2 Speranze su un rito da 1 Stress.** Resta 1 Stress. Le Speranze rendono di più su un'Esperienza o un Aiuto.

**Caso E — più catalizzatori.** Un solo dimezzamento.

**Caso F — doppio 1 su DC 20.** Successo critico, come da regole Dualità. L'effetto resta dentro l'intento del rituale.

**Caso G — i due Conti a 0 nello stesso tiro.** Accadono entrambi. Il celebrante usa comunque una **nuova azione** per il Tiro Rituale.

**Caso H — fabbrica di Speranza.** Non si aprono Conti per azioni non pertinenti, non si ripete lo stesso rito senza cambiamenti, non valgono Esperienze onnicomprensive. Ogni tiro di preparazione dà al GM le normali occasioni di Paura: non esiste un sottogioco senza rischio.

**Caso I — resuscitare un PG.** I rituali non duplicano la resurrezione ufficiale né altre capacità di alto livello. Un evento eccezionale di campagna può esistere, ma è un progetto narrativo a sé, non un risultato garantito dalla tabella del Peso.

**Caso J — danno enorme travestito.** Aprire una faglia sotto la fortezza dell'antagonista è possibile solo come scelta di storia giustificata dalla scena, mai come «Grave a cento PNG senza tiro».

**Caso K — Guerriero celebrante.** Un Guerriero (Lama e Osso) conosce «Lama che Ricorda» e usa Forza o Presenza come tratto annotato. Celebra normalmente; i privilegi che modificano i Tiri Incantesimo non si applicano, perché il suo non è un Tiro Incantesimo.

**Caso L — Dominio sbagliato.** Un Bardo (Grazia e Codice) trova un rituale di Splendore. Può studiarlo come curiosità della storia, ma non celebrarlo né fare da co-celebrante finché non ottiene quel Dominio (per esempio con il multiclasse).

**Caso M — co-celebrante che fugge.** Se un co-celebrante abbandona la scena prima dell'attivazione, non paga e non conta per il limite. Se senza di lui il Peso supera il limite, il rito non può partire finché non torna o si trova un'alternativa.

### Limiti della validazione

I test misurano probabilità e pressione numerica. Non misurano ritmo al tavolo, soddisfazione, creatività, percezione di eroismo, reperibilità dei catalizzatori, capacità del GM di inventare catastrofi coerenti, né quanto la divisione dello Stress cambi le scelte dei giocatori. Sono esclusi i privilegi di classe individuali, gli attacchi diretti contro chi prepara, la saturazione reale dei tetti di Speranza e Paura, e gli incidenti che rendono impossibile continuare. **Il 79,7% del profilo preparato non è la probabilità di salvare qualunque castello**: vale solo *se* il limite è già rispettato *e* il celebrante riesce ad agire.

## 16. Scelte di bilanciamento

**1 — Rituali legati ai Domini, non a scuole separate.** Ogni classe accede ai rituali dei suoi due Domini. Più personaggi possono celebrare, e il legame con la scheda è immediato.

**2 — Rituali conosciuti, non improvvisati.** Un rituale si trova e si studia. Il mondo controlla quali effetti esistono; i giocatori hanno un motivo per cercare maestri, grimori e luoghi.

**3 — Peso al posto di una risorsa inesistente.** Il Peso dimensiona il rito senza introdurre una nuova riserva da segnare. Si spende solo Stress.

**4 — Stress condivisibile, ma con minimi.** Celebrante e co-celebranti pagano almeno 1 a testa. Il rito di gruppo diventa sostenibile senza che qualcuno partecipi gratis.

**5 — Coro limitato a +2.** Senza tetto, un gruppo numeroso supererebbe i limiti di Rango e renderebbe inutile la crescita. Con +2, un gruppo di Rango 2 arriva al livello di un celebrante solitario di Rango 3. È la modifica che più merita un playtest.

**6 — Speranza moderata.** Al massimo −1 Stress con 2 Speranze, mai a 0.

**7 — Conti senza fallimento automatico.** Il Conto di conseguenze genera un evento, non annulla il rito.

**8 — Contraccolpo leggibile.** Nessuna conversione Peso→danno; le Soglie misurano le conseguenze solo quando la catastrofe colpisce davvero un corpo.

---

# PARTE IV — GUIDA E FONTI

## 17. Per la prima sessione

In sessione zero, decidere se abilitare l'opzione e spiegare la differenza fra **incantesimo** (carta Dominio, immediato, meccanico) e **rituale** (sapere specifico, lento, narrativo). Ogni giocatore crea con il GM il suo primo rituale, legato al background. Prima di un rito importante, compilare la scheda del §13 a voce e mostrare costi e rischi. In combattimento usare un solo Conto di progresso e aggiungere quello di conseguenze **solo** quando c'è una minaccia reale.

Conviene preparare **due o tre rituali da scoprire** legati ai conflitti della campagna, e due o tre catalizzatori regionali, invece di distribuirli a caso.

### Risposte rapide

**Posso celebrare in combattimento?** Sì, se riesco a preparare e ho un'azione successiva per attivare. **Il Guerriero può celebrare?** Sì, i rituali dei suoi Domini. **Un alleato senza il Dominio può pagare Stress per me?** No, può aiutare con azioni e Speranza. **Il co-celebrante deve conoscere il rituale?** No, deve avere il Dominio. **Tiro con Paura ma supero la DC: fallisco?** No, riesco con una complicazione. **Fallisco con Speranza: guadagno Speranza?** Sì, e la catastrofe arriva comunque. **Il critico mi rimborsa lo Stress del rito?** Il costo è già pagato; il critico libera 1 Stress come da regole base. **Posso improvvisare un rituale?** No, solo adattare area e bersagli di uno che conosco. **Due catalizzatori fanno un quarto?** No. **Rito Estremo al livello 1?** A volte: Estrema Individuale pesa 5 e rientra nel limite di 6; un rito Estremo su area Enorme no, senza un'eccezione narrativa.

## 18. Fonti e separazione degli interventi

### Riferimenti ufficiali Daggerheart

- **Daggerheart — Manuale Base 1.2:** pp. **90–92** (Dualità, Stress, Soglie di Danno); pp. **107–109** (riposi e risorse); p. **111** (livelli e Ranghi: Rango 1 livello 1, Rango 2 livelli 2–4, Rango 3 livelli 5–7, Rango 4 livelli 8–10); p. **156** (Paura del GM); pp. **164–165** (Conti alla Rovescia). Domini, Tiri d'Azione di Gruppo, Aiutare un Alleato e mossa Lavorare a un Progetto secondo il Manuale Base e il System Reference Document 1.0.
- **Daggerheart Homebrew Kit v1.0:** principi di progettazione dei contenuti personalizzati.
- **Daggerheart: Hope & Fear — edizione italiana 2026:** Strega, Warlock, Patrono, Favore e Dominio del Terrore (§10).

*Le pagine citate sono quelle stampate; nei PDF la numerazione del lettore può essere diversa.*

### Proposte simili trovate in rete

La proposta più vicina è **«Ritual Magic — Custom Rules for Daggerheart» di Dexter Brye**, condivisa su Scribd. Anche lì il giocatore sceglie uno dei suoi Domini per dare forma al rito, il costo si paga in Stress e la Difficoltà sale con il livello del rituale (quattro livelli, da 2 a 7 Stress e da DC 13 a 22, più un livello banale senza tiro). Gli alleati possono unirsi con un Tiro d'Azione di Gruppo, ma solo se hanno un Tratto da Incantatore; i rituali restano narrativi, temporanei, non vincolano creature e non contrastano altra magia.

Le differenze principali di questa edizione: accesso per **tutte** le classi tramite i Domini; rituali da **conoscere**, non composti liberamente; area come moltiplicatore separato dalla Potenza; limite di canalizzazione per Rango; catalizzatori e Ancoraggi; Stress divisibile fra co-celebranti con minimi; preparazione con Conti dinamici in conflitto.

### Regole create per questa conversione (non ufficiali)

Tradizioni rituali per Dominio; regole di apprendimento e scoperta; Peso e moltiplicatori d'area; limiti di canalizzazione 6/8/10/12; Coro (+1, massimo +2); formula Peso→Stress; riduzione con 2 Speranze; Stress condiviso con minimi; Difficoltà 11/14/17/20; Conti 4/6/6/8; catalizzatori e Ancoraggi; criteri di catastrofe con Speranza; riferimenti di contraccolpo; limiti sui nuovi tentativi.

**Stato editoriale:** **v2.0 — completa e verificata al computer, pronta per il tavolo; non certificata da playtest umano.**
