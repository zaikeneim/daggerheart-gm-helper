/**
 * Prove dei componenti: i dialoghi caricati con lazy() e i lettori dei file possono impiegare più di un
 * secondo quando l'intera suite gira in parallelo. Il limite predefinito di findBy… e waitFor (1 s) dava
 * rossi che sparivano eseguendo il file da solo.
 */
if (typeof document !== 'undefined') {
  const { configure } = await import('@testing-library/dom')
  configure({ asyncUtilTimeout: 5000 })
}

export {}
