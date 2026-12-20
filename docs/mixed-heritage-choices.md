# Scelta libera dei privilegi nelle origini miste

Ogni origine mista conserva due privilegi scelti liberamente fra quelli delle origini del retaggio. Le due scelte possono essere entrambe superiori, entrambe inferiori oppure provenire entrambe dalla stessa origine. Lo stesso privilegio della stessa origine non può essere duplicato.

La posizione nella scheda e la posizione nella carta sono distinte. `firstFrom` e `secondFrom` conservano la provenienza; il campo facoltativo `featureIndices` indica, per ciascuna scelta, 0 per il privilegio superiore e 1 per quello inferiore. Le schede precedenti senza questo campo mantengono la corrispondenza originale `[0, 1]`, senza riscrittura dei salvataggi. Passando a un'origine standard o personalizzata, questi metadati vengono rimossi.

I bonus e le capacità riconoscono origine e indice effettivo del privilegio, indipendentemente dalla sua posizione nella scheda. Lo scambio sposta insieme provenienza, indice e testi. Il Mutaforma continua ad attivare una sola delle due scelte: le combinazioni preesistenti mantengono la stessa chiave di identità; una combinazione nuova registra anche gli indici, così un cambio di privilegio non può essere confuso con una modifica narrativa.

Il file JSON completo e quello condivisibile conservano gli indici. Le carte del personaggio, il Markdown e la scheda stampabile usano i privilegi effettivamente scelti. Le vecchie schede si leggono senza migrazione distruttiva; gli indici malformati vengono esclusi durante l'import.
