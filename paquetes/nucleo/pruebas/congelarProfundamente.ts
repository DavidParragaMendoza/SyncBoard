export function congelarProfundamente<T>(valor: T): T {
  if (valor === null || typeof valor !== 'object') {
    return valor;
  }

  if (Array.isArray(valor)) {
    for (const elemento of valor) {
      congelarProfundamente(elemento);
    }
  } else {
    for (const propiedad of Object.values(valor as Record<string, unknown>)) {
      congelarProfundamente(propiedad);
    }
  }

  return Object.freeze(valor);
}
