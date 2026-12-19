// =====================================================================
// MyFolio - datos.js
// Todo lo que tiene que ver con GUARDAR los datos y HACER LAS CUENTAS.
// Por ahora guarda en el navegador (localStorage), en el mismo aparato.
// En la etapa 2 se cambia este archivo para sincronizar con internet,
// y el resto de la app no se entera del cambio.
// =====================================================================

// ---------- Colores fijos ----------
const GRIS = "#93A1BD";

// Paleta de 10 colores para cuentas y categorías
const COLORES_CUENTA = [
  "#3B82F6", // azul
  "#22D3EE", // celeste
  "#34D399", // verde
  "#A3E635", // lima
  "#FBBF24", // amarillo
  "#FB923C", // naranja
  "#F87171", // rojo
  "#F472B6", // rosa
  "#A78BFA", // violeta
  "#E2E8F0", // blanco
];

const PRIORIDADES = {
  1: { nombre: "Imprescindible", color: "#F87171" },
  2: { nombre: "Importante", color: "#FBBF24" },
  3: { nombre: "Deseable", color: "#34D399" },
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
  "agosto", "septiembre", "octubre", "noviembre", "diciembre"];


// ---------- Plata: leer y mostrar al estilo argentino ----------
// Toda la plata se guarda en CENTAVOS (números enteros), para no tener
// errores de redondeo. Ej: $ 1.500,50 se guarda como 150050.

/** Convierte lo que escribís ("12.500", "1500,50", "$ 3000") en centavos.
 *  Devuelve null si no es un número válido. */
function leerMonto(texto) {
  let t = String(texto).trim().replace(/\$/g, "").replace(/\s/g, "");
  if (!t) return 0;
  if (t.includes(",")) {
    // Estilo argentino: el punto separa miles y la coma los decimales
    t = t.replace(/\./g, "").replace(",", ".");
  } else if (t.includes(".")) {
    const partes = t.split(".");
    // "12.500" o "1.250.000" -> son puntos de miles
    if (partes.length > 2 || partes[partes.length - 1].length === 3) {
      t = t.replace(/\./g, "");
    }
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const [entero, decimales = ""] = t.split(".");
  let centavos = parseInt(entero, 10) * 100 + parseInt((decimales + "00").slice(0, 2), 10);
  if (decimales.length > 2 && Number(decimales[2]) >= 5) centavos += 1; // redondeo
  return centavos;
}

/** 12345650 -> "$ 123.456,50" */
function mostrarMonto(centavos) {
  const signo = centavos < 0 ? "-" : "";
  const abs = Math.abs(centavos);
  const pesos = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cent = String(abs % 100).padStart(2, "0");
  return `${signo}$ ${pesos},${cent}`;
}

/** 20000000 -> "200.000" (sin $ y sin ",00"), para poner en un campo a editar. */
function montoParaEditar(centavos) {
  let t = mostrarMonto(centavos).replace("$ ", "");
  if (t.endsWith(",00")) t = t.slice(0, -3);
  return t;
}

/** Para los gráficos: 2500000 -> "$ 25 mil", 150000000 -> "$ 1,5 M" */
function montoCorto(centavos) {
  const pesos = centavos / 100;
  if (pesos >= 1000000) return "$ " + (pesos / 1000000).toFixed(1).replace(".", ",").replace(",0", "") + " M";
  if (pesos >= 1000) return "$ " + Math.round(pesos / 1000) + " mil";
  return "$ " + Math.round(pesos);
}


// ---------- Fechas ----------
function dosCifras(n) { return String(n).padStart(2, "0"); }

/** "2026-12" (año-mes de hoy) */
function mesActual() {
  const h = new Date();
  return `${h.getFullYear()}-${dosCifras(h.getMonth() + 1)}`;
}

/** "2026-12-18" */
function fechaDeHoy() {
  const h = new Date();
  return `${mesActual()}-${dosCifras(h.getDate())}`;
}

/** "2026-12-18 23:40" */
function fechaYHora() {
  const h = new Date();
  return `${fechaDeHoy()} ${dosCifras(h.getHours())}:${dosCifras(h.getMinutes())}`;
}


// =====================================================================
// Datos: todo lo guardado, y las funciones para leerlo y cambiarlo.
// =====================================================================
const Datos = (() => {
  const CLAVE = "myfolio-datos";
  let d = null;   // acá vive todo mientras la app está abierta

  function vacio() {
    return {
      version: 1,
      siguienteId: 1,     // para numerar todo lo que se crea
      perfil: null,       // { nombre, sal, pinHash }
      ajustes: {},        // bordes, color principal, etc.
      cuentas: [],        // { id, nombre, saldo, color }
      fijos: [],          // { id, nombre, monto, dia, cuentaId, ultimoPago }
      compras: [],        // { id, nombre, precio, prioridad, cuentaId, compradoEn, compradoCuenta }
      categorias: [],     // { id, nombre }
      gastos: [],         // { id, monto, cuentaId, descripcion, categoriaId, fecha, tipo: "comun" | "hormiga" }
    };
  }

  function cargar() {
    try {
      d = JSON.parse(localStorage.getItem(CLAVE));
    } catch (e) {
      d = null;
    }
    if (!d || !Array.isArray(d.cuentas)) d = vacio();
    prepararInicial();
  }

  function guardar() {
    localStorage.setItem(CLAVE, JSON.stringify(d));
    if (typeof Sync !== "undefined") Sync.hayCambios();   // si está sincronizando, sube la copia
  }

  function nuevoId() {
    return d.siguienteId++;
  }

  /** Cosas que se hacen una sola vez: las categorías iniciales. */
  function prepararInicial() {
    if (!d.ajustes.categoriasIniciales) {
      for (const nombre of ["Comida", "Salidas", "Transporte", "Kiosco"]) {
        d.categorias.push({ id: nuevoId(), nombre });
      }
      d.ajustes.categoriasIniciales = true;
      guardar();
    }
  }

  function mismoNombre(a, b) {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
  }

  function buscarCuenta(id) {
    return d.cuentas.find(c => c.id === id) || null;
  }

  /** Suma (o resta, si es negativo) plata a una cuenta. */
  function moverPlata(cuentaId, centavos) {
    const c = buscarCuenta(cuentaId);
    if (c) c.saldo += centavos;
  }

  // ---------- Ajustes ----------
  function ajuste(clave, porDefecto) {
    return clave in d.ajustes ? d.ajustes[clave] : porDefecto;
  }

  function guardarAjuste(clave, valor) {
    d.ajustes[clave] = valor;
    guardar();
  }

  // ---------- Perfil ----------
  function perfil() { return d.perfil; }
  function guardarPerfil(p) { d.perfil = p; guardar(); }

  // ---------- Cuentas ----------
  function listarCuentas() { return d.cuentas; }

  function colorSiguiente() {
    return COLORES_CUENTA[d.cuentas.length % COLORES_CUENTA.length];
  }

  function crearCuenta(nombre, saldo, color) {
    if (d.cuentas.some(c => mismoNombre(c.nombre, nombre))) return "Ya tenés una cuenta con ese nombre.";
    d.cuentas.push({ id: nuevoId(), nombre, saldo, color });
    guardar();
    return null;
  }

  function actualizarCuenta(id, nombre, saldo, color) {
    if (d.cuentas.some(c => c.id !== id && mismoNombre(c.nombre, nombre))) return "Ya tenés una cuenta con ese nombre.";
    Object.assign(buscarCuenta(id), { nombre, saldo, color });
    guardar();
    return null;
  }

  function eliminarCuenta(id) {
    d.cuentas = d.cuentas.filter(c => c.id !== id);
    // Lo que usaba esa cuenta queda "sin cuenta" (no se borra)
    d.fijos.forEach(f => { if (f.cuentaId === id) f.cuentaId = null; });
    d.compras.forEach(c => { if (c.cuentaId === id) c.cuentaId = null; });
    guardar();
  }

  function nombreCuenta(id) {
    const c = buscarCuenta(id);
    return c ? c.nombre : null;
  }

  // ---------- Pagos fijos ----------
  function listarFijos() {
    return [...d.fijos].sort((a, b) => a.dia - b.dia || a.nombre.localeCompare(b.nombre));
  }

  function crearFijo(datos) {
    d.fijos.push({ id: nuevoId(), ultimoPago: null, ...datos });
    guardar();
  }

  function actualizarFijo(id, datos) {
    Object.assign(d.fijos.find(f => f.id === id), datos);
    guardar();
  }

  function eliminarFijo(id) {
    d.fijos = d.fijos.filter(f => f.id !== id);
    guardar();
  }

  /** Descuenta el pago de su cuenta y lo marca como pagado este mes. */
  function pagarFijo(id) {
    const f = d.fijos.find(x => x.id === id);
    moverPlata(f.cuentaId, -f.monto);
    f.ultimoPago = mesActual();
    guardar();
  }

  /** Si lo marcaste como pagado por error: devuelve la plata a la cuenta. */
  function deshacerPagoFijo(id) {
    const f = d.fijos.find(x => x.id === id);
    if (f.ultimoPago === mesActual()) {
      moverPlata(f.cuentaId, f.monto);
      f.ultimoPago = null;
      guardar();
    }
  }

  // ---------- Compras planificadas ----------
  function comprasPendientes() {
    return d.compras.filter(c => !c.compradoEn).sort((a, b) => a.prioridad - b.prioridad || a.id - b.id);
  }

  function comprasHechas() {
    return d.compras.filter(c => c.compradoEn)
      .sort((a, b) => b.compradoEn.localeCompare(a.compradoEn) || b.id - a.id);
  }

  function crearCompra(datos) {
    d.compras.push({ id: nuevoId(), compradoEn: null, compradoCuenta: null, ...datos });
    guardar();
  }

  function actualizarCompra(id, datos) {
    Object.assign(d.compras.find(c => c.id === id), datos);
    guardar();
  }

  function eliminarCompra(id) {
    d.compras = d.compras.filter(c => c.id !== id);
    guardar();
  }

  /** Descuenta el precio de la cuenta elegida y la pasa a "Ya comprado". */
  function comprar(id) {
    const c = d.compras.find(x => x.id === id);
    moverPlata(c.cuentaId, -c.precio);
    c.compradoEn = fechaDeHoy();
    c.compradoCuenta = nombreCuenta(c.cuentaId) || "";
    guardar();
  }

  // ---------- Categorías ----------
  function listarCategorias() {
    return [...d.categorias].sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  /** Crea la categoría (o devuelve la que ya existe con ese nombre). */
  function crearCategoria(nombre) {
    const existente = d.categorias.find(c => mismoNombre(c.nombre, nombre));
    if (existente) return existente.id;
    const id = nuevoId();
    d.categorias.push({ id, nombre });
    guardar();
    return id;
  }

  function renombrarCategoria(id, nombre) {
    if (d.categorias.some(c => c.id !== id && mismoNombre(c.nombre, nombre))) return "Ya existe una categoría con ese nombre.";
    d.categorias.find(c => c.id === id).nombre = nombre;
    guardar();
    return null;
  }

  function eliminarCategoria(id) {
    d.categorias = d.categorias.filter(c => c.id !== id);
    d.gastos.forEach(g => { if (g.categoriaId === id) g.categoriaId = null; });
    guardar();
  }

  function colorCategoria(id) {
    return id == null ? GRIS : COLORES_CUENTA[(id - 1) % COLORES_CUENTA.length];
  }

  // ---------- Gastos (comunes y hormiga) ----------
  /** Los gastos viejos no tenían tipo: eran todos hormiga. */
  const tipoDe = g => g.tipo || "hormiga";
  function crearGasto(datos) {
    d.gastos.push({ id: nuevoId(), fecha: fechaYHora(), ...datos });
    moverPlata(datos.cuentaId, -datos.monto);
    d.ajustes.ultimaCuentaGasto = datos.cuentaId;
    guardar();
  }

  function actualizarGasto(id, datos) {
    const g = d.gastos.find(x => x.id === id);
    moverPlata(g.cuentaId, g.monto);           // devuelve lo de antes...
    moverPlata(datos.cuentaId, -datos.monto);  // ...y descuenta lo nuevo
    Object.assign(g, datos);
    guardar();
  }

  /** Borra el gasto y devuelve la plata a la cuenta. */
  function eliminarGasto(id) {
    const g = d.gastos.find(x => x.id === id);
    moverPlata(g.cuentaId, g.monto);
    d.gastos = d.gastos.filter(x => x.id !== id);
    guardar();
  }

  /** mes = "2026-12". Devuelve los gastos de ese mes, del más nuevo al más viejo.
      tipo = "comun" o "hormiga" (sin tipo: todos). */
  function gastosDelMes(mes, tipo) {
    return d.gastos.filter(g => g.fecha.startsWith(mes) && (!tipo || tipoDe(g) === tipo))
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id)
      .map(g => {
        const cat = d.categorias.find(c => c.id === g.categoriaId);
        return { ...g, tipo: tipoDe(g), nombreCategoria: cat ? cat.nombre : null, nombreCuenta: nombreCuenta(g.cuentaId) };
      });
  }

  // ---------- Cuánto podés gastar ----------
  function pendienteDe(fijo) {
    return fijo.ultimoPago !== mesActual();
  }

  /** Saldo de cada cuenta menos sus pagos fijos que todavía no pagaste este mes. */
  function podesGastar() {
    const porCuenta = {};
    let total = 0;
    for (const c of d.cuentas) {
      const pendiente = d.fijos.filter(f => f.cuentaId === c.id && pendienteDe(f))
        .reduce((s, f) => s + f.monto, 0);
      porCuenta[c.id] = c.saldo - pendiente;
      total += porCuenta[c.id];
    }
    // Pagos fijos sin cuenta asignada: se restan del total
    total -= d.fijos.filter(f => f.cuentaId == null && pendienteDe(f)).reduce((s, f) => s + f.monto, 0);
    return { porCuenta, total };
  }

  function pendienteDelMes() {
    return d.fijos.filter(pendienteDe).reduce((s, f) => s + f.monto, 0);
  }

  // ---------- Exportar / importar (copia de seguridad) ----------
  function exportar() {
    return JSON.stringify(d, null, 2);
  }

  /** Reemplaza todos los datos por los de un archivo exportado. Devuelve un error o null. */
  function importar(texto) {
    let nuevo;
    try {
      nuevo = JSON.parse(texto);
    } catch (e) {
      return "El archivo no es una copia de MyFolio.";
    }
    const listas = ["cuentas", "fijos", "compras", "categorias", "gastos"];
    if (!nuevo || !listas.every(l => Array.isArray(nuevo[l]))) return "El archivo no es una copia de MyFolio.";
    d = { ...vacio(), ...nuevo };
    guardar();
    return null;
  }

  return {
    cargar, ajuste, guardarAjuste, perfil, guardarPerfil,
    listarCuentas, colorSiguiente, crearCuenta, actualizarCuenta, eliminarCuenta, nombreCuenta,
    listarFijos, crearFijo, actualizarFijo, eliminarFijo, pagarFijo, deshacerPagoFijo,
    comprasPendientes, comprasHechas, crearCompra, actualizarCompra, eliminarCompra, comprar,
    listarCategorias, crearCategoria, renombrarCategoria, eliminarCategoria, colorCategoria,
    crearGasto, actualizarGasto, eliminarGasto, gastosDelMes,
    podesGastar, pendienteDelMes, exportar, importar,
  };
})();
