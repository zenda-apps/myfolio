// =====================================================================
// MyFolio - app.js
// Lo que se VE: arma la pantalla, las pestañas y los paneles, y responde a los toques.
// Para guardar o calcular plata usa las funciones de datos.js.
// =====================================================================

const TEXTO_AYUDA_PODES_GASTAR =
  "Es tu plata menos los pagos fijos que todavía no pagaste este mes.\n\n" +
  "Tocá una cuenta en la fila de abajo para ver cuánto podés gastar solo con esa.";

// Estado de la pantalla (lo que está elegido o abierto ahora)
const hoy = new Date();
const estado = {
  cuentaElegida: null,   // null = "Todas" en "Podés gastar"
  pestana: "fijos",      // pestaña abierta
  mesVisto: [hoy.getFullYear(), hoy.getMonth() + 1],  // mes que se ve en Gastos hormiga
  verGraficos: false,
};

// ---------- Versión y novedades ----------
// Cada vez que se publica una actualización: subir VERSION_APP y escribir sus novedades.
// El recuadro "Actualización nueva" aparece una sola vez, después de entrar con el perfil.
const VERSION_APP = "2.1";
const NOVEDADES = [
  "Sincronización con Google: tus datos iguales en el celular y en la PC.",
  "Se activa desde ⚙ Ajustes y es opcional: sin cuenta, MyFolio sigue igual que siempre.",
];

const TEXTO_AYUDA_TIPO =
  "Gasto común: lo que pagás en el día a día y querés tener anotado, como el supermercado, " +
  "una carga de la SUBE o una salida.\n\n" +
  "Gasto hormiga: esos gastos chiquitos que se repiten y casi no notás, como un café o un alfajor. " +
  "Separarlos te ayuda a ver cuánto suman al mes.";

const TEXTO_AYUDA_SYNC =
  "La sincronización es opcional. No es necesario conectar tu cuenta de Google para usar MyFolio: " +
  "sin ella, la aplicación funciona de forma completa y tus datos se guardan únicamente en este dispositivo.\n\n" +
  "Esta opción sirve para mantener la misma información en varios dispositivos, por ejemplo en tu computadora y en tu celular. " +
  "Al activarla, se guarda una copia de tus datos en el servidor de Zenda y cada cambio se actualiza automáticamente " +
  "en los demás dispositivos donde hayas iniciado sesión.\n\n" +
  "De tu cuenta de Google solo se usan tu nombre y tu correo electrónico, para identificarte. Nadie más puede ver tus datos. " +
  "Podés dejar de sincronizar o borrar la copia guardada en cualquier momento desde esta misma sección.";

const NOMBRE_TIPO = { comun: "gasto común", hormiga: "gasto hormiga" };

const TEXTO_AYUDA_CATEGORIA =
  "Categorizar tus gastos te ayuda a ver en qué se te va la plata sin darte cuenta. " +
  "Con esto se arman los gráficos de barras y de torta. " +
  "Si no lo categorizás ahora, podés hacerlo después.";

// ---------- Ayudantes ----------

/** Evita que un nombre con símbolos raros rompa la pantalla. */
function esc(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Elige texto blanco o negro según qué se lea mejor sobre ese color. */
function textoSobre(color) {
  const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? "#0A0E17" : "#FFFFFF";
}

/** Crea un elemento a partir de un pedacito de HTML. */
function crear(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}


// =====================================================================
// Paneles (formularios que suben desde abajo)
// =====================================================================

/** Abre un panel. "armar" recibe el panel y le agrega campos y botones. */
function abrirPanel(titulo, armar) {
  const fondo = crear(`
    <div class="panel-fondo">
      <div class="panel" role="dialog" aria-label="${esc(titulo)}">
        <div class="manija"></div>
        <h2>${esc(titulo)}</h2>
        <div class="cuerpo"></div>
      </div>
    </div>`);
  document.body.appendChild(fondo);
  const cuerpo = fondo.querySelector(".cuerpo");

  const panel = {
    cuerpo,
    alEnter: null,

    cerrar() {
      document.removeEventListener("keydown", teclas);
      fondo.classList.remove("abierto");
      setTimeout(() => fondo.remove(), 230);
    },

    /** Título chiquito de un campo, con "?" opcional que muestra una explicación. */
    etiqueta(texto, ayuda) {
      const fila = crear(`<div class="etiqueta">${esc(texto)}</div>`);
      cuerpo.appendChild(fila);
      if (ayuda) {
        const signo = crear(`<button type="button" class="ayuda" aria-label="Ayuda">?</button>`);
        const explicacion = crear(`<div class="explicacion oculto">${esc(ayuda)}</div>`);
        signo.onclick = () => explicacion.classList.toggle("oculto");
        fila.appendChild(signo);
        cuerpo.appendChild(explicacion);
      }
    },

    /** Campo de texto. tipo "monto" abre el teclado numérico en el celular. */
    campo(texto, valor = "", { tipo, ayuda } = {}) {
      panel.etiqueta(texto, ayuda);
      const input = crear(`<input class="campo" autocomplete="off">`);
      input.value = valor;
      if (tipo === "monto") input.inputMode = "decimal";
      if (tipo === "numero") input.inputMode = "numeric";
      cuerpo.appendChild(input);
      return input;
    },

    /** Fila de opciones para elegir una. opciones = [{valor, texto, color}] */
    selector(texto, opciones, elegido, { ayuda } = {}) {
      panel.etiqueta(texto, ayuda);
      if (!opciones.length) {
        cuerpo.appendChild(crear(`<div class="chico" style="margin-bottom:14px">Primero creá una cuenta en "Dónde está tu plata".</div>`));
        return null;
      }
      const caja = crear(`<div class="selector"></div>`);
      cuerpo.appendChild(caja);
      const sel = {
        valor: undefined,
        botones: new Map(),
        agregar(op, elegir = true) {
          const b = crear(`<button type="button" class="opcion">${esc(op.texto)}</button>`);
          b.onclick = () => sel.elegir(op.valor);
          b.dataset.color = op.color || "";
          caja.insertBefore(b, caja.querySelector(".extra"));
          sel.botones.set(op.valor, b);
          if (elegir) sel.elegir(op.valor);
        },
        elegir(valor) {
          sel.valor = valor;
          for (const [v, b] of sel.botones) {
            const color = b.dataset.color || getComputedStyle(document.documentElement).getPropertyValue("--acento").trim();
            b.style.background = v === valor ? color : "";
            b.style.color = v === valor ? textoSobre(color) : "";
          }
        },
        extra(texto, accion) {
          const b = crear(`<button type="button" class="opcion extra">${esc(texto)}</button>`);
          b.onclick = accion;
          caja.appendChild(b);
        },
      };
      opciones.forEach(op => sel.agregar(op, false));
      if (sel.botones.has(elegido)) sel.elegir(elegido);
      else if (opciones.length) sel.elegir(opciones[0].valor);
      return sel;
    },

    /** Círculos de colores para elegir uno. */
    colores(texto, elegido) {
      panel.etiqueta(texto);
      const caja = crear(`<div class="colores"></div>`);
      cuerpo.appendChild(caja);
      const sel = { valor: elegido };
      for (const c of COLORES_CUENTA) {
        const b = crear(`<button type="button" class="color" style="background:${c}" aria-label="Color"></button>`);
        b.onclick = () => {
          sel.valor = c;
          caja.querySelectorAll(".color").forEach(x => x.classList.toggle("elegido", x === b));
        };
        if (c === elegido) b.classList.add("elegido");
        caja.appendChild(b);
      }
      return sel;
    },

    texto(t) {
      cuerpo.appendChild(crear(`<div class="chico" style="margin-bottom:12px">${esc(t)}</div>`));
    },

    zonaError() {
      panel.errorEl = crear(`<div class="error"></div>`);
      cuerpo.appendChild(panel.errorEl);
    },

    error(t) {
      panel.errorEl.textContent = t;
    },

    /** Botones de abajo: Guardar, Cancelar y (si se pasa) Eliminar con confirmación. */
    botones({ guardar, eliminar, textoGuardar = "Guardar" }) {
      const fila = crear(`<div class="acciones"></div>`);
      if (eliminar) {
        const b = crear(`<button type="button" class="boton peligro">Eliminar</button>`);
        b.onclick = () => {
          if (!b.classList.contains("confirmar")) {   // primer toque: pide confirmar
            b.classList.add("confirmar");
            b.textContent = "Sí, eliminar";
            return;
          }
          eliminar();
          panel.cerrar();
        };
        fila.appendChild(b);
      }
      fila.appendChild(crear(`<div class="espacio"></div>`));
      const cancelar = crear(`<button type="button" class="boton secundario">Cancelar</button>`);
      cancelar.onclick = () => panel.cerrar();
      fila.appendChild(cancelar);
      const ok = crear(`<button type="button" class="boton">${esc(textoGuardar)}</button>`);
      ok.onclick = guardar;
      fila.appendChild(ok);
      cuerpo.appendChild(fila);
      panel.alEnter = guardar;
    },

    /** Lee un monto de un campo; si está mal, muestra el error y devuelve null. */
    leerPlata(input, nombre = "el monto") {
      const c = leerMonto(input.value);
      if (c === null || c === 0) {
        panel.error(`Escribí ${nombre}. Ejemplo: 15000 o 15.000,50`);
        return null;
      }
      return c;
    },
  };

  function teclas(e) {
    if (e.key === "Escape") panel.cerrar();
    if (e.key === "Enter" && panel.alEnter) { e.preventDefault(); panel.alEnter(); }
  }
  document.addEventListener("keydown", teclas);
  fondo.addEventListener("click", e => { if (e.target === fondo) panel.cerrar(); });  // tocar afuera cierra

  armar(panel);
  requestAnimationFrame(() => fondo.classList.add("abierto"));
  const primero = cuerpo.querySelector("input");
  if (primero && window.matchMedia("(min-width: 700px)").matches) primero.focus();
  return panel;
}

function abrirAyuda(titulo, texto) {
  abrirPanel(titulo, p => {
    p.cuerpo.appendChild(crear(`<div style="white-space:pre-line;line-height:1.45;margin-bottom:18px">${esc(texto)}</div>`));
    const ok = crear(`<div class="acciones"><div class="espacio"></div><button type="button" class="boton">Entendido</button></div>`);
    ok.querySelector("button").onclick = () => p.cerrar();
    p.cuerpo.appendChild(ok);
    p.alEnter = () => p.cerrar();
  });
}


// =====================================================================
// Pantalla principal
// =====================================================================

function dibujar() {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="saludo">
      <span class="marca">MyFolio</span>
      <span class="hola">·&nbsp; Hola, ${esc((Datos.perfil() || {}).nombre || "")}</span>
      <button type="button" class="engranaje" id="abrir-ajustes" aria-label="Ajustes">⚙</button>
    </div>

    <div class="instalar oculto" id="instalar">
      <div><b>Instalá MyFolio</b><div class="chico">Queda con su ícono, como cualquier app, y abre sin internet.</div></div>
      <button type="button" class="boton chico" id="instalar-si">Instalar</button>
      <button type="button" class="cerrar-aviso" id="instalar-no" aria-label="Cerrar">✕</button>
    </div>

    <div class="cabecera">
      <div class="podes">
        <div class="fila">
          <span class="chico">Podés gastar</span>
          <button type="button" class="ayuda" id="ayuda-podes" aria-label="Qué es Podés gastar">?</button>
        </div>
        <div class="numero" id="podes-numero"></div>
        <div class="chips" id="chips"></div>
      </div>
      <div class="resumen">
        <div class="caja">
          <div class="chico">Pagos fijos pendientes</div>
          <div class="valor" id="pendiente"></div>
          <div class="nota" id="pendiente-nota"></div>
        </div>
        <div class="caja">
          <div class="chico">Gastos hormiga</div>
          <div class="valor" id="hormiga"></div>
          <div class="nota" id="hormiga-nota"></div>
        </div>
      </div>
    </div>

    <div class="titulo-seccion">Dónde está tu plata</div>
    <div class="cuentas" id="cuentas"></div>

    <button type="button" class="anotar-gasto" id="anotar-gasto">
      <span class="anotar-mas">+</span>
      <span class="anotar-texto"><b>Anotar un gasto</b><span>El súper, la SUBE, una salida… en segundos</span></span>
    </button>

    <div class="pestanas" id="pestanas">
      <button type="button" class="pestana" data-pestana="fijos">Pagos fijos</button>
      <button type="button" class="pestana" data-pestana="compras">Compras<span class="solo-pc"> planificadas</span></button>
      <button type="button" class="pestana" data-pestana="comun">Gastos<span class="solo-pc"> comunes</span></button>
      <button type="button" class="pestana" data-pestana="hormiga"><span class="solo-pc">Gastos </span>Hormiga</button>
    </div>
    <div class="contenido" id="contenido"></div>

    <button type="button" class="boton flotante" id="nuevo-gasto">+ Gasto</button>
  `;
  // El botón flotante carga el tipo de la pestaña abierta; "Anotar un gasto" siempre arranca en común
  document.getElementById("nuevo-gasto").onclick = () => panelGasto(null, estado.pestana === "hormiga" ? "hormiga" : "comun");
  document.getElementById("anotar-gasto").onclick = () => panelGasto(null, "comun");
  document.getElementById("abrir-ajustes").onclick = panelAjustes;
  mostrarAvisoInstalar();

  document.getElementById("ayuda-podes").onclick = () =>
    abrirAyuda("¿Qué es \"Podés gastar\"?", TEXTO_AYUDA_PODES_GASTAR);
  document.querySelectorAll(".pestana").forEach(b => {
    b.onclick = () => { estado.pestana = b.dataset.pestana; dibujarPestana(); };
  });

  refrescar();
}

/** Vuelve a dibujar todo lo que depende de los datos. */
function refrescar() {
  const cuentas = Datos.listarCuentas();
  if (!cuentas.some(c => c.id === estado.cuentaElegida)) estado.cuentaElegida = null;

  dibujarPodesGastar();

  const pendiente = Datos.pendienteDelMes();
  document.getElementById("pendiente").textContent = mostrarMonto(pendiente);
  document.getElementById("pendiente").style.color = pendiente ? "" : "var(--verde)";
  document.getElementById("pendiente-nota").textContent = pendiente ? "este mes" : "¡todo pagado!";

  const gastado = Datos.gastosDelMes(mesActual(), "hormiga").reduce((s, g) => s + g.monto, 0);
  document.getElementById("hormiga").textContent = mostrarMonto(gastado);
  document.getElementById("hormiga-nota").textContent = "en " + MESES[new Date().getMonth()];

  dibujarCuentas();
  dibujarPestana();
}

function dibujarPodesGastar() {
  const { porCuenta, total } = Datos.podesGastar();
  const valor = estado.cuentaElegida == null ? total : porCuenta[estado.cuentaElegida];
  const numero = document.getElementById("podes-numero");
  numero.textContent = mostrarMonto(valor);
  numero.classList.toggle("negativo", valor < 0);

  // Mini pestañas: "Todas" + una por cada cuenta que exista
  const chips = document.getElementById("chips");
  chips.innerHTML = "";
  const cuentas = Datos.listarCuentas();
  if (!cuentas.length) return;
  const acento = getComputedStyle(document.documentElement).getPropertyValue("--acento").trim();
  const opciones = [{ id: null, nombre: "Todas", color: acento }, ...cuentas];
  for (const c of opciones) {
    const b = crear(`<button type="button" class="chip">${esc(c.nombre)}</button>`);
    if (c.id === estado.cuentaElegida) {
      b.style.background = c.color;
      b.style.color = textoSobre(c.color);
    }
    b.onclick = () => { estado.cuentaElegida = c.id; dibujarPodesGastar(); };
    chips.appendChild(b);
  }
}

function dibujarCuentas() {
  const caja = document.getElementById("cuentas");
  caja.innerHTML = "";
  for (const c of Datos.listarCuentas()) {
    const t = crear(`
      <button type="button" class="tarjeta" style="--color:${c.color}">
        <div class="nombre">●&nbsp; ${esc(c.nombre)}</div>
        <div class="saldo ${c.saldo < 0 ? "negativo" : ""}">${mostrarMonto(c.saldo)}</div>
      </button>`);
    t.onclick = () => panelCuenta(c);
    caja.appendChild(t);
  }
  const agregar = crear(`<button type="button" class="agregar">+&nbsp; Agregar cuenta</button>`);
  agregar.onclick = () => panelCuenta(null);
  caja.appendChild(agregar);
}

function dibujarPestana() {
  document.querySelectorAll(".pestana").forEach(b =>
    b.classList.toggle("activa", b.dataset.pestana === estado.pestana));
  const contenido = document.getElementById("contenido");
  contenido.innerHTML = "";
  ({ fijos: dibujarFijos, compras: dibujarCompras,
     comun: c => dibujarGastos(c, "comun"), hormiga: c => dibujarGastos(c, "hormiga") })[estado.pestana](contenido);
}

/** Texto gris chiquito arriba de una lista. */
function aviso(caja, texto) {
  caja.appendChild(crear(`<div class="chico" style="margin-bottom:10px">${esc(texto)}</div>`));
}

/** Botón ancho "+ Agregar ..." al final de una lista. */
function filaAgregar(caja, texto, accion) {
  const b = crear(`<button type="button" class="agregar" style="min-height:0">+&nbsp; ${esc(texto)}</button>`);
  b.onclick = accion;
  caja.appendChild(b);
}

const SVG_TACHO = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F87171" stroke-width="2"
  stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>`;


// =====================================================================
// Pestaña: Pagos fijos
// =====================================================================

/** Texto y color del estado de un pago fijo en este mes. */
function estadoFijo(f) {
  if (f.ultimoPago === mesActual()) return ["✓ Pagado este mes", "var(--verde)"];
  const h = new Date();
  const ultimoDiaDelMes = new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate();
  const vence = Math.min(f.dia, ultimoDiaDelMes);
  const faltan = vence - h.getDate();
  if (faltan < 0) return [`Vencido (era el día ${vence})`, "var(--rojo)"];
  if (faltan === 0) return ["Vence hoy", "var(--amarillo)"];
  if (faltan <= 3) return [`Vence en ${faltan} día${faltan > 1 ? "s" : ""}`, "var(--amarillo)"];
  return [`Vence el día ${vence}`, "var(--gris)"];
}

function dibujarFijos(caja) {
  const fijos = Datos.listarFijos();
  if (fijos.length) {
    const total = fijos.reduce((s, f) => s + f.monto, 0);
    const pagado = fijos.filter(f => f.ultimoPago === mesActual()).reduce((s, f) => s + f.monto, 0);
    aviso(caja, `Este mes pagaste ${mostrarMonto(pagado)} de ${mostrarMonto(total)}.`);
  } else {
    aviso(caja, "Cargá lo que pagás todos los meses: alquiler, servicios, suscripciones…");
  }
  for (const f of fijos) {
    const [textoEstado, color] = estadoFijo(f);
    const pagado = f.ultimoPago === mesActual();
    const fila = crear(`
      <div class="fila-item">
        <div class="medio">
          <div class="nombre">${esc(f.nombre)}</div>
          <div class="detalle"><span class="estado" style="color:${color}">${esc(textoEstado)}</span>
            &nbsp;·&nbsp; ${esc(Datos.nombreCuenta(f.cuentaId) || "sin cuenta")}</div>
        </div>
        <div class="derecha">
          <div class="monto" style="${pagado ? "color:var(--gris)" : ""}">${mostrarMonto(f.monto)}</div>
          ${pagado ? "" : `<button type="button" class="boton chico">Pagar</button>`}
        </div>
      </div>`);
    fila.onclick = () => panelFijo(f);
    const pagar = fila.querySelector(".boton");
    if (pagar) {
      pagar.onclick = e => {
        e.stopPropagation();   // que no abra también el panel de editar
        if (Datos.nombreCuenta(f.cuentaId) == null) return panelFijo(f);  // sin cuenta: elegir una
        Datos.pagarFijo(f.id);
        refrescar();
      };
    }
    caja.appendChild(fila);
  }
  filaAgregar(caja, "Agregar pago fijo", () => panelFijo(null));
}


// =====================================================================
// Pestaña: Compras planificadas
// =====================================================================

function dibujarCompras(caja) {
  const pendientes = Datos.comprasPendientes();
  const hechas = Datos.comprasHechas();
  if (!pendientes.length && !hechas.length) {
    aviso(caja, "Anotá lo que querés comprar. Te digo si te alcanza, en orden de prioridad.");
  } else if (pendientes.length) {
    aviso(caja, "En orden de prioridad. \"Te alcanza\" se calcula con lo que podés gastar en la cuenta elegida.");
  }

  // Lo que queda para gastar en cada cuenta: se va "usando" en orden de prioridad
  const disponible = { ...Datos.podesGastar().porCuenta };
  for (const c of pendientes) {
    const prioridad = PRIORIDADES[c.prioridad];
    const cuenta = Datos.nombreCuenta(c.cuentaId);
    let textoEstado, color;
    if (cuenta == null) {
      [textoEstado, color] = ["Elegí con qué lo vas a pagar", "var(--amarillo)"];
    } else if (disponible[c.cuentaId] >= c.precio) {
      [textoEstado, color] = ["✓ Te alcanza", "var(--verde)"];
      disponible[c.cuentaId] -= c.precio;
    } else {
      const falta = c.precio - Math.max(disponible[c.cuentaId], 0);
      [textoEstado, color] = [`Te faltan ${mostrarMonto(falta)}`, "var(--rojo)"];
    }
    const fila = crear(`
      <div class="fila-item">
        <div class="medio">
          <span class="pastilla" style="background:${prioridad.color}">${prioridad.nombre}</span>
          <div class="nombre" style="margin-top:5px">${esc(c.nombre)}</div>
          <div class="detalle"><span class="estado" style="color:${color}">${esc(textoEstado)}</span>
            ${cuenta ? `&nbsp;·&nbsp; con ${esc(cuenta)}` : ""}</div>
        </div>
        <div class="derecha">
          <div class="monto">${mostrarMonto(c.precio)}</div>
          ${cuenta ? `<button type="button" class="boton chico secundario">Comprar</button>` : ""}
        </div>
      </div>`);
    fila.onclick = () => panelCompra(c);
    const comprar = fila.querySelector(".boton");
    if (comprar) comprar.onclick = e => { e.stopPropagation(); panelComprar(c); };
    caja.appendChild(fila);
  }
  filaAgregar(caja, "Agregar compra planificada", () => panelCompra(null));

  // Ya comprado: al final, en gris y tachado, con el tachito para borrarlo
  if (hechas.length) caja.appendChild(crear(`<div class="subtitulo">Ya comprado</div>`));
  for (const c of hechas) {
    const [a, m, d] = c.compradoEn.split("-");
    const fila = crear(`
      <div class="fila-item hecha">
        <div class="medio">
          <div class="nombre">${esc(c.nombre)}</div>
          <div class="detalle">Comprado el ${d}/${m}/${a}${c.compradoCuenta ? " con " + esc(c.compradoCuenta) : ""}</div>
        </div>
        <div class="monto">${mostrarMonto(c.precio)}</div>
        <button type="button" class="tacho" aria-label="Eliminar">${SVG_TACHO}</button>
      </div>`);
    fila.querySelector(".tacho").onclick = () => { Datos.eliminarCompra(c.id); refrescar(); };
    caja.appendChild(fila);
  }
}


// =====================================================================
// Pestañas: Gastos comunes y Gastos hormiga (funcionan igual)
// =====================================================================

function cambiarMes(paso) {
  let [a, m] = estado.mesVisto;
  m += paso;
  if (m === 0) { a--; m = 12; }
  if (m === 13) { a++; m = 1; }
  estado.mesVisto = [a, m];
  dibujarPestana();
}

function dibujarGastos(caja, tipo) {
  const [a, m] = estado.mesVisto;
  const h = new Date();
  const esEsteMes = a === h.getFullYear() && m === h.getMonth() + 1;
  const gastos = Datos.gastosDelMes(`${a}-${dosCifras(m)}`, tipo);

  // Flechitas para cambiar de mes
  const nav = crear(`
    <div class="mes">
      <button type="button" aria-label="Mes anterior">‹</button>
      <div class="nombre-mes">${MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1)} ${a}</div>
      <button type="button" aria-label="Mes siguiente" ${esEsteMes ? "disabled" : ""}>›</button>
    </div>`);
  const [atras, adelante] = nav.querySelectorAll("button");
  atras.onclick = () => cambiarMes(-1);
  adelante.onclick = () => cambiarMes(1);
  caja.appendChild(nav);

  const total = gastos.reduce((s, g) => s + g.monto, 0);
  caja.appendChild(crear(`<div class="chico">Gastaste en total</div>`));
  caja.appendChild(crear(`<div class="total-mes">${mostrarMonto(total)}</div>`));

  if (!gastos.length) {
    aviso(caja, (tipo === "hormiga" ? "No hay gastos hormiga en este mes." : "No hay gastos comunes en este mes.") +
      (esEsteMes ? (tipo === "hormiga" ? " Tocá \"+ Gasto\" para cargar uno." : " Tocá \"Anotar un gasto\" para cargar uno.") : ""));
    return;
  }

  // Por categoría, de la que más a la que menos
  const porCategoria = new Map();
  for (const g of gastos) {
    const clave = g.categoriaId ?? "sin";
    const actual = porCategoria.get(clave) || { id: g.categoriaId, nombre: g.nombreCategoria || "Sin categoría", monto: 0 };
    actual.monto += g.monto;
    porCategoria.set(clave, actual);
  }
  const categorias = [...porCategoria.values()].sort((x, y) => y.monto - x.monto);

  caja.appendChild(crear(`<div class="subtitulo fuerte">Por categoría</div>`));
  for (const c of categorias) {
    const color = Datos.colorCategoria(c.id);
    const porcentaje = Math.round(c.monto * 100 / total);
    const fila = crear(`
      <div class="fila-item categoria" style="${c.id == null ? "cursor:default" : ""}">
        <div class="punto" style="background:${color}"></div>
        <div class="medio">
          <div class="nombre">${esc(c.nombre)}</div>
          <div class="barra"><div style="width:${porcentaje}%;background:${color}"></div></div>
        </div>
        <div class="monto">${mostrarMonto(c.monto)}</div>
        <div class="porcentaje">${porcentaje}%</div>
      </div>`);
    if (c.id != null) fila.onclick = () => panelCategoria(c.id, c.nombre);
    caja.appendChild(fila);
  }

  // Gráficos (opcionales)
  const botonGraficos = crear(`<button type="button" class="boton chico secundario" style="margin:6px 0 12px">
    ${estado.verGraficos ? "Ocultar gráficos" : "Ver gráficos"}</button>`);
  botonGraficos.onclick = () => { estado.verGraficos = !estado.verGraficos; dibujarPestana(); };
  caja.appendChild(botonGraficos);
  if (estado.verGraficos) caja.appendChild(graficos(categorias, total));

  // Lista de cada gasto
  caja.appendChild(crear(`<div class="subtitulo fuerte">Gastos del mes</div>`));
  for (const g of gastos) {
    const fila = crear(`
      <div class="fila-item">
        <div class="chico" style="width:42px">${g.fecha.slice(8, 10)}/${g.fecha.slice(5, 7)}</div>
        <div class="medio">
          <div class="nombre">${esc(g.descripcion || g.nombreCategoria || "Gasto")}</div>
          <div class="detalle">${esc(g.nombreCategoria || "Sin categoría")} &nbsp;·&nbsp; ${esc(g.nombreCuenta || "cuenta eliminada")}</div>
        </div>
        <div class="monto">${mostrarMonto(g.monto)}</div>
      </div>`);
    fila.onclick = () => panelGasto(g);
    caja.appendChild(fila);
  }
}

/** Gráfico de barras y de torta, dibujados con SVG (sin instalar nada). */
function graficos(categorias, total) {
  const datos = categorias.map(c => ({ ...c, color: Datos.colorCategoria(c.id) }));

  // --- Barras ---
  const barras = datos.slice(0, 7);
  const maximo = Math.max(...barras.map(b => b.monto));
  const ancho = 440, alto = 230, abajo = 192, arriba = 28;
  const paso = ancho / barras.length;
  const grosor = Math.min(46, paso * 0.6);
  let svgBarras = `<line x1="6" y1="${abajo}" x2="${ancho - 6}" y2="${abajo}" stroke="#26375E"/>`;
  barras.forEach((b, i) => {
    const centro = paso * i + paso / 2;
    const h = Math.max(2, (abajo - arriba) * b.monto / maximo);
    const corto = b.nombre.length <= 9 ? b.nombre : b.nombre.slice(0, 8) + "…";
    svgBarras += `
      <rect x="${centro - grosor / 2}" y="${abajo - h}" width="${grosor}" height="${h}" rx="5" fill="${b.color}"/>
      <text x="${centro}" y="${abajo - h - 8}" fill="#fff" font-size="14" font-weight="700" text-anchor="middle">${esc(montoCorto(b.monto))}</text>
      <text x="${centro}" y="${abajo + 22}" fill="#93A1BD" font-size="13" text-anchor="middle">${esc(corto)}</text>`;
  });

  // --- Torta ---
  let svgTorta = "";
  let angulo = -Math.PI / 2;   // arranca arriba
  for (const d of datos) {
    const parte = d.monto / total;
    if (parte >= 0.9999) {
      svgTorta += `<circle cx="100" cy="100" r="92" fill="${d.color}"/>`;
      break;
    }
    const fin = angulo + parte * 2 * Math.PI;
    const x1 = 100 + 92 * Math.cos(angulo), y1 = 100 + 92 * Math.sin(angulo);
    const x2 = 100 + 92 * Math.cos(fin), y2 = 100 + 92 * Math.sin(fin);
    svgTorta += `<path d="M100,100 L${x1},${y1} A92,92 0 ${parte > 0.5 ? 1 : 0} 1 ${x2},${y2} Z"
      fill="${d.color}" stroke="#111C33" stroke-width="2"/>`;
    angulo = fin;
  }
  const leyenda = datos.slice(0, 8).map(d =>
    `<div><span class="punto" style="background:${d.color}"></span>${esc(d.nombre)} &nbsp;<span class="chico">${Math.round(d.monto * 100 / total)}%</span></div>`).join("");

  return crear(`
    <div class="graficos">
      <div class="caja grafico">
        <div class="chico" style="margin-bottom:6px">Gastos por categoría</div>
        <svg viewBox="0 0 ${ancho} ${alto}">${svgBarras}</svg>
      </div>
      <div class="caja grafico">
        <div class="chico" style="margin-bottom:6px">Cómo se reparte</div>
        <div class="torta"><svg viewBox="0 0 200 200">${svgTorta}</svg><div class="leyenda">${leyenda}</div></div>
      </div>
    </div>`);
}


// =====================================================================
// Paneles de las pestañas
// =====================================================================

function opcionesCuentas() {
  return Datos.listarCuentas().map(c => ({ valor: c.id, texto: c.nombre, color: c.color }));
}

function panelFijo(fijo) {
  abrirPanel(fijo ? "Editar pago fijo" : "Nuevo pago fijo", p => {
    const nombre = p.campo("Nombre (ej. Alquiler, Netflix)", fijo ? fijo.nombre : "");
    const monto = p.campo("Monto por mes", fijo ? montoParaEditar(fijo.monto) : "", { tipo: "monto" });
    const dia = p.campo("Día del mes en que vence (1 a 31)", fijo ? String(fijo.dia) : "", { tipo: "numero" });
    const cuenta = p.selector("¿De qué cuenta sale?", opcionesCuentas(), fijo ? fijo.cuentaId : null);
    if (fijo && fijo.ultimoPago === mesActual()) {
      const b = crear(`<button type="button" class="boton chico secundario" style="color:var(--amarillo);margin-bottom:12px">
        Marcar como no pagado (te devuelve la plata)</button>`);
      b.onclick = () => { Datos.deshacerPagoFijo(fijo.id); p.cerrar(); refrescar(); };
      p.cuerpo.appendChild(b);
    }
    p.zonaError();
    p.botones({
      guardar() {
        const n = nombre.value.trim();
        if (!n) return p.error("Escribí un nombre.");
        const m = p.leerPlata(monto);
        if (m === null) return;
        const d = Number(dia.value.trim());
        if (!Number.isInteger(d) || d < 1 || d > 31) return p.error("El día tiene que ser un número del 1 al 31.");
        if (!cuenta) return p.error("Primero creá una cuenta.");
        const datos = { nombre: n, monto: m, dia: d, cuentaId: cuenta.valor };
        if (fijo) Datos.actualizarFijo(fijo.id, datos); else Datos.crearFijo(datos);
        p.cerrar();
        refrescar();
      },
      eliminar: fijo ? () => { Datos.eliminarFijo(fijo.id); refrescar(); } : null,
    });
  });
}

function panelCompra(compra) {
  abrirPanel(compra ? "Editar compra planificada" : "Nueva compra planificada", p => {
    const nombre = p.campo("¿Qué querés comprar?", compra ? compra.nombre : "");
    const precio = p.campo("Precio", compra ? montoParaEditar(compra.precio) : "", { tipo: "monto" });
    const prioridad = p.selector("Prioridad",
      Object.entries(PRIORIDADES).map(([v, x]) => ({ valor: Number(v), texto: x.nombre, color: x.color })),
      compra ? compra.prioridad : 2);
    const cuenta = p.selector("¿Con qué lo vas a pagar?", opcionesCuentas(), compra ? compra.cuentaId : null);
    p.zonaError();
    p.botones({
      guardar() {
        const n = nombre.value.trim();
        if (!n) return p.error("Escribí qué querés comprar.");
        const pr = p.leerPlata(precio, "el precio");
        if (pr === null) return;
        if (!cuenta) return p.error("Primero creá una cuenta.");
        const datos = { nombre: n, precio: pr, prioridad: prioridad.valor, cuentaId: cuenta.valor };
        if (compra) Datos.actualizarCompra(compra.id, datos); else Datos.crearCompra(datos);
        p.cerrar();
        refrescar();
      },
      eliminar: compra ? () => { Datos.eliminarCompra(compra.id); refrescar(); } : null,
    });
  });
}

function panelComprar(compra) {
  const cuenta = Datos.nombreCuenta(compra.cuentaId);
  abrirPanel("¿Ya lo compraste?", p => {
    p.cuerpo.appendChild(crear(`<div style="font-size:17px;margin-bottom:6px">${esc(compra.nombre)}<br>
      <b>${mostrarMonto(compra.precio)}</b> con ${esc(cuenta)}</div>`));
    p.texto(`Se van a descontar ${mostrarMonto(compra.precio)} de ${cuenta} y pasa a "Ya comprado".`);
    p.botones({
      textoGuardar: "Sí, lo compré",
      guardar() { Datos.comprar(compra.id); p.cerrar(); refrescar(); },
    });
  });
}

function panelGasto(gasto, tipoInicial = "comun") {
  abrirPanel(gasto ? "Editar gasto" : "Nuevo gasto", p => {
    const monto = p.campo("Monto", gasto ? montoParaEditar(gasto.monto) : "", { tipo: "monto" });
    const tipo = p.selector("Tipo de gasto", [
      { valor: "comun", texto: "Común", color: null },
      { valor: "hormiga", texto: "Hormiga", color: null },
    ], gasto ? gasto.tipo : tipoInicial, { ayuda: TEXTO_AYUDA_TIPO });
    const cuenta = p.selector("¿Con qué pagaste?", opcionesCuentas(),
      gasto ? gasto.cuentaId : Datos.ajuste("ultimaCuentaGasto", null));
    const descripcion = p.campo("Descripción (opcional)", gasto ? gasto.descripcion : "");
    const opciones = [{ valor: null, texto: "Sin categoría", color: null },
      ...Datos.listarCategorias().map(c => ({ valor: c.id, texto: c.nombre, color: Datos.colorCategoria(c.id) }))];
    const categoria = p.selector("Categoría (opcional)", opciones, gasto ? gasto.categoriaId : null,
      { ayuda: TEXTO_AYUDA_CATEGORIA });

    // "+ Nueva": muestra un campo para crear una categoría ahí mismo
    const nueva = crear(`<div class="nueva-categoria oculto">
      <input class="campo" placeholder="Nombre de la categoría" autocomplete="off">
      <button type="button" class="boton chico">Crear</button></div>`);
    const nuevaInput = nueva.querySelector("input");
    function crearCategoria() {
      const n = nuevaInput.value.trim();
      if (!n) return p.error("Escribí el nombre de la categoría.");
      const id = Datos.crearCategoria(n);
      if (categoria.botones.has(id)) categoria.elegir(id);
      else categoria.agregar({ valor: id, texto: n, color: Datos.colorCategoria(id) });
      nuevaInput.value = "";
      nueva.classList.add("oculto");
      p.error("");
    }
    nueva.querySelector("button").onclick = crearCategoria;
    categoria.extra("+ Nueva", () => { nueva.classList.remove("oculto"); nuevaInput.focus(); });
    p.cuerpo.appendChild(nueva);

    p.zonaError();
    p.botones({
      guardar() {
        if (document.activeElement === nuevaInput) return crearCategoria();  // Enter en "categoría nueva"
        const m = p.leerPlata(monto);
        if (m === null) return;
        if (!cuenta) return p.error("Primero creá una cuenta.");
        const datos = { monto: m, cuentaId: cuenta.valor, descripcion: descripcion.value.trim(),
                        categoriaId: categoria.valor, tipo: tipo.valor };
        if (gasto) Datos.actualizarGasto(gasto.id, datos); else Datos.crearGasto(datos);
        p.cerrar();
        refrescar();
      },
      eliminar: gasto ? () => { Datos.eliminarGasto(gasto.id); refrescar(); } : null,
    });
    if (gasto) p.texto("Si lo eliminás, la plata vuelve a la cuenta.");
    if (!gasto) setTimeout(() => monto.focus(), 250);   // listo para escribir el monto
  });
}

function panelCategoria(id, nombreActual) {
  abrirPanel("Editar categoría", p => {
    const nombre = p.campo("Nombre", nombreActual);
    p.texto("Si la eliminás, sus gastos quedan \"Sin categoría\".");
    p.zonaError();
    p.botones({
      guardar() {
        const n = nombre.value.trim();
        if (!n) return p.error("Escribí un nombre.");
        const error = Datos.renombrarCategoria(id, n);
        if (error) return p.error(error);
        p.cerrar();
        refrescar();
      },
      eliminar: () => { Datos.eliminarCategoria(id); refrescar(); },
    });
  });
}


// =====================================================================
// Panel de cuenta (crear / editar)
// =====================================================================

function panelCuenta(cuenta) {
  abrirPanel(cuenta ? "Editar cuenta" : "Nueva cuenta", p => {
    const nombre = p.campo("Nombre (ej. Mercado Pago, Efectivo)", cuenta ? cuenta.nombre : "");
    const monto = p.campo("¿Cuánta plata tiene?", cuenta ? montoParaEditar(cuenta.saldo) : "", { tipo: "monto" });
    const color = p.colores("Color", cuenta ? cuenta.color : Datos.colorSiguiente());
    p.zonaError();
    p.botones({
      guardar() {
        const n = nombre.value.trim();
        if (!n) return p.error("Escribí un nombre.");
        const saldo = leerMonto(monto.value);
        if (saldo === null) return p.error("Monto inválido. Ejemplo: 15000 o 15.000,50");
        const error = cuenta
          ? Datos.actualizarCuenta(cuenta.id, n, saldo, color.valor)
          : Datos.crearCuenta(n, saldo, color.valor);
        if (error) return p.error(error);
        p.cerrar();
        refrescar();
      },
      eliminar: cuenta ? () => { Datos.eliminarCuenta(cuenta.id); refrescar(); } : null,
    });
  });
}


// =====================================================================
// Ajustes: color principal y bordes
// =====================================================================

const ACENTOS = {
  Azul: "#3B82F6", Celeste: "#06B6D4", Verde: "#22C55E", Violeta: "#8B5CF6",
  Rosa: "#EC4899", Rojo: "#EF4444", Naranja: "#F97316", Blanco: "#F1F5F9",
};

/** Mezcla dos colores (t=0 el primero, t=1 el segundo). */
function mezclar(c1, c2, t) {
  const a = [1, 3, 5].map(i => parseInt(c1.slice(i, i + 2), 16));
  const b = [1, 3, 5].map(i => parseInt(c2.slice(i, i + 2), 16));
  return "#" + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, "0")).join("");
}

/** Pone en la pantalla el color y los bordes guardados. */
function aplicarAjustes(acento = Datos.ajuste("acento", ACENTOS.Azul),
                        redondeado = Datos.ajuste("redondeado", true)) {
  const raiz = document.documentElement.style;
  raiz.setProperty("--acento", acento);
  raiz.setProperty("--texto-acento", textoSobre(acento));
  raiz.setProperty("--radio", redondeado ? "14px" : "0px");
  raiz.setProperty("--radio-chico", redondeado ? "9px" : "0px");
  raiz.setProperty("--radio-panel", redondeado ? "18px" : "0px");
}

function panelAjustes() {
  abrirPanel("⚙  Ajustes", p => {
    let acento = Datos.ajuste("acento", ACENTOS.Azul);
    let redondeado = Datos.ajuste("redondeado", true);

    const bordes = p.selector("Bordes",
      [{ valor: false, texto: "Rectos" }, { valor: true, texto: "Redondeados" }], redondeado);

    p.etiqueta("Color principal");
    const colores = crear(`<div class="colores"></div>`);
    const nombreColor = crear(`<div class="chico" style="margin:-8px 0 14px"></div>`);
    for (const [nombre, c] of Object.entries(ACENTOS)) {
      const b = crear(`<button type="button" class="color" style="background:${c}" aria-label="${nombre}"></button>`);
      b.onclick = () => { acento = c; vista(); };
      b.dataset.color = c;
      colores.appendChild(b);
    }
    p.cuerpo.appendChild(colores);
    p.cuerpo.appendChild(nombreColor);

    // Cada cambio se ve en el momento; si cancelás, vuelve a como estaba
    function vista() {
      redondeado = bordes.valor;
      aplicarAjustes(acento, redondeado);
      colores.querySelectorAll(".color").forEach(b => b.classList.toggle("elegido", b.dataset.color === acento));
      nombreColor.textContent = Object.keys(ACENTOS).find(n => ACENTOS[n] === acento) || "";
      bordes.elegir(bordes.valor);   // repinta el botón elegido con el color nuevo
    }
    const elegirOriginal = bordes.elegir;
    bordes.elegir = v => { elegirOriginal(v); if (redondeado !== v) { redondeado = v; aplicarAjustes(acento, v); } };
    vista();

    p.botones({
      guardar() {
        Datos.guardarAjuste("acento", acento);
        Datos.guardarAjuste("redondeado", redondeado);
        p.cerrar();
        dibujar();
      },
    });
    const cerrarOriginal = p.cerrar;
    p.cerrar = () => { aplicarAjustes(); cerrarOriginal(); };   // si no guardaste, vuelve lo de antes

    // --- Sincronización ---
    seccionSincronizar(p);

    // --- Copia de seguridad ---
    p.cuerpo.appendChild(crear(`<div class="separador"></div>`));
    p.etiqueta("Copia de seguridad");
    p.texto("Guardá un archivo con todos tus datos, o cargá uno para pasarlos a otro aparato (por ejemplo, de la PC al celular).");
    const fila = crear(`<div class="acciones" style="flex-wrap:wrap">
      <button type="button" class="boton secundario">Exportar mis datos</button>
      <button type="button" class="boton secundario">Importar datos</button></div>`);
    const [exportar, importar] = fila.querySelectorAll("button");
    exportar.onclick = exportarDatos;
    importar.onclick = () => importarDatos(p);
    p.cuerpo.appendChild(fila);
  });
}

function exportarDatos() {
  const archivo = new Blob([Datos.exportar()], { type: "application/json" });
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = `myfolio-copia-${fechaDeHoy()}.json`;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

/** Elige un archivo de copia y, después de confirmar, reemplaza los datos. */
function importarDatos(panelAbierto) {
  const elegir = document.createElement("input");
  elegir.type = "file";
  elegir.accept = ".json,application/json";
  elegir.onchange = async () => {
    const texto = await elegir.files[0].text();
    if (panelAbierto) panelAbierto.cerrar();
    abrirPanel("¿Reemplazar tus datos?", p => {
      p.texto("Todo lo que hay ahora en este aparato se cambia por lo del archivo. " +
              "Si el archivo trae un perfil, después vas a entrar con ese nombre y PIN.");
      p.zonaError();
      p.botones({
        textoGuardar: "Sí, importar",
        guardar() {
          const error = Datos.importar(texto);
          if (error) return p.error(error);
          location.reload();   // arranca de nuevo con los datos nuevos
        },
      });
    });
  };
  elegir.click();
}


// =====================================================================
// PIN: se guarda "mezclado" (hash), nunca el número tal cual.
// Es el mismo método que la versión de Python, así el PIN sirve en las dos.
// =====================================================================

const aHex = bytes => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
const deHex = hex => Uint8Array.from(hex.match(/../g).map(x => parseInt(x, 16)));

async function cifrarPin(pin, salHex) {
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: deHex(salHex), iterations: 200000 }, clave, 256);
  return aHex(new Uint8Array(bits));
}


// =====================================================================
// Animación de entrada: tres sobres suben, aparece el nombre y una línea
// se completa (3,5 s). Después la pantalla sube y deja ver la siguiente.
// =====================================================================

function mostrarAnimacion(alTerminar) {
  const acento = Datos.ajuste("acento", ACENTOS.Azul);
  const sobres = [0.4, 0.7, 1].map((t, i) =>
    `<div class="sobre" style="background:${mezclar("#0A0E17", acento, t)};--i:${i}"></div>`).join("");
  const capa = crear(`
    <div class="animacion">
      <div class="sobres">${sobres}</div>
      <div class="anim-titulo">MyFolio</div>
      <div class="anim-frase">tus finanzas, en orden</div>
      <div class="anim-linea"><div></div></div>
    </div>`);
  document.body.appendChild(capa);

  let terminada = false;
  function terminar() {
    if (terminada) return;
    terminada = true;
    alTerminar();                       // arma la pantalla de abajo...
    capa.classList.add("subir");        // ...y esta sube para mostrarla
    setTimeout(() => capa.remove(), 750);
  }
  capa.onclick = terminar;              // un toque la saltea
  setTimeout(terminar, 3500);
}


// =====================================================================
// Pantallas de entrada: crear perfil (la primera vez) y pedir el PIN
// =====================================================================

function pantallaCrearPerfil() {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="entrada">
      <div class="bienvenida">
        <h1>Bienvenido a MyFolio</h1>
        <div class="chico">Creá tu perfil. Esto se hace una sola vez.<br>Tu PIN te lo va a pedir cada vez que entres.</div>
      </div>
      <div class="formulario">
        <div class="etiqueta">Tu nombre</div>
        <input class="campo" id="perfil-nombre" autocomplete="off">
        <div class="etiqueta">PIN (4 a 6 números)</div>
        <input class="campo" id="perfil-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">
        <div class="etiqueta">Repetí el PIN</div>
        <input class="campo" id="perfil-pin2" type="password" inputmode="numeric" maxlength="6" autocomplete="off">
        <div class="error" id="perfil-error"></div>
        <button type="button" class="boton ancho" id="perfil-crear">Crear perfil</button>
        <button type="button" class="enlace" id="perfil-importar">¿Ya usabas MyFolio en otro aparato? Importar mis datos</button>
        <div class="separador-o"><span>o</span></div>
        <div id="perfil-google"></div>
        <div class="chico" style="text-align:center;color:var(--gris);margin-top:8px">Si ya sincronizaste en otro aparato, entrá con Google y traemos tus datos.</div>
      </div>
    </div>`;
  const error = t => { document.getElementById("perfil-error").textContent = t; };

  async function crearPerfil() {
    const nombre = document.getElementById("perfil-nombre").value.trim();
    const pin = document.getElementById("perfil-pin").value.trim();
    const pin2 = document.getElementById("perfil-pin2");
    if (!nombre) return error("Escribí tu nombre.");
    if (!/^\d{4,6}$/.test(pin)) return error("El PIN tiene que tener de 4 a 6 números.");
    if (pin !== pin2.value.trim()) { pin2.value = ""; return error("Los dos PIN no coinciden."); }
    const sal = aHex(crypto.getRandomValues(new Uint8Array(16)));
    Datos.guardarPerfil({ nombre, sal, pinHash: await cifrarPin(pin, sal) });
    Datos.guardarAjuste("versionVista", VERSION_APP);   // alguien nuevo no necesita ver novedades
    dibujar();
  }
  document.getElementById("perfil-crear").onclick = crearPerfil;
  document.getElementById("perfil-importar").onclick = () => importarDatos(null);
  document.getElementById("perfil-google").appendChild(botonGoogle("Continuar con Google"));
  app.querySelectorAll("input").forEach(i => i.onkeydown = e => { if (e.key === "Enter") crearPerfil(); });
}

function pantallaPin(perfil) {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div class="entrada">
      <div class="bienvenida">
        <h1>Bienvenido de nuevo, ${esc(perfil.nombre)}</h1>
        <div class="chico">Tocá tu perfil para entrar.</div>
      </div>
      <div class="formulario centrado">
        <button type="button" class="perfil" id="perfil">
          <div class="avatar">${esc(perfil.nombre.slice(0, 1).toUpperCase())}</div>
          <div class="perfil-nombre">${esc(perfil.nombre)}</div>
          <div class="chico" id="perfil-aviso">Tocá para entrar</div>
        </button>
        <div id="zona-pin" class="oculto">
          <div class="etiqueta" style="justify-content:center;margin-top:18px">PIN</div>
          <input class="campo pin" id="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">
          <div class="error" id="pin-error"></div>
          <button type="button" class="boton ancho" id="entrar">Entrar</button>
        </div>
      </div>
    </div>`;
  const tarjeta = document.getElementById("perfil");
  const zona = document.getElementById("zona-pin");
  const input = document.getElementById("pin");

  tarjeta.onclick = () => {
    tarjeta.classList.add("elegido");
    document.getElementById("perfil-aviso").textContent = "✓  Seleccionado";
    zona.classList.remove("oculto");
    input.focus();
  };
  async function entrar() {
    if (await cifrarPin(input.value.trim(), perfil.sal) === perfil.pinHash) {
      dibujar();
      setTimeout(mostrarNovedades, 450);
    } else {
      document.getElementById("pin-error").textContent = "PIN incorrecto. Probá de nuevo.";
      input.value = "";
      input.focus();
    }
  }
  document.getElementById("entrar").onclick = entrar;
  input.onkeydown = e => { if (e.key === "Enter") entrar(); };
}


// =====================================================================
// Sincronización: elegir qué datos usar la primera vez
// =====================================================================

function preguntarQueDatos() {
  return new Promise(listo => {
    let elegido = null;
    abrirPanel("Ya tenés datos en tu cuenta", p => {
      p.texto("Encontramos datos de MyFolio guardados en tu cuenta de Google, y este aparato también tiene los suyos. ¿Con cuáles te querés quedar?");
      const nube = crear(`<button type="button" class="boton ancho">Usar los de mi cuenta</button>`);
      const aca = crear(`<button type="button" class="boton secundario ancho" style="margin-top:10px">Usar los de este aparato</button>`);
      p.cuerpo.appendChild(nube);
      p.cuerpo.appendChild(aca);
      p.cuerpo.appendChild(crear(`<div class="chico" style="margin-top:12px;color:var(--gris)">Los que no elijas se reemplazan.</div>`));
      const cerrar = p.cerrar;
      p.cerrar = () => { cerrar(); listo(elegido); };
      nube.onclick = () => { elegido = "nube"; p.cerrar(); };
      aca.onclick = () => { elegido = "aparato"; p.cerrar(); };
    });
  });
}

// Ícono de Google para los botones
const LOGO_GOOGLE = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;

function botonGoogle(texto) {
  const b = crear(`<button type="button" class="boton-google">${LOGO_GOOGLE}<span>${esc(texto)}</span></button>`);
  b.onclick = () => Sync.entrarConGoogle();
  return b;
}

/** Sección de Ajustes: activar, ver el estado o dejar de sincronizar. */
function seccionSincronizar(p) {
  p.cuerpo.appendChild(crear(`<div class="separador"></div>`));
  p.etiqueta("Sincronización", TEXTO_AYUDA_SYNC);
  const caja = crear(`<div></div>`);
  p.cuerpo.appendChild(caja);

  function pintar() {
    caja.innerHTML = "";
    if (!Sync.conectado()) {
      const i = Sync.info();
      caja.appendChild(crear(`<div class="chico" style="color:var(--gris);margin-bottom:10px">${
        i.vencida ? "Tu sesión venció. Volvé a entrar para seguir sincronizando."
                  : "Activala para tener tus datos en todos tus aparatos."}</div>`));
      caja.appendChild(botonGoogle("Sincronizar con Google"));
      return;
    }
    const i = Sync.info();
    const cuando = i.ultimaSync ? new Date(i.ultimaSync).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "todavía no";
    caja.appendChild(crear(`<div class="estado-sync">
      <div><b>✓ Sincronizando</b> con ${esc(Sync.cuenta())}</div>
      <div class="chico">${i.pendiente ? "Guardando cambios…" : "Última vez: " + esc(cuando)}${i.error ? "<br>" + esc(i.error) : ""}</div>
    </div>`));
    const fila = crear(`<div class="acciones" style="flex-wrap:wrap">
      <button type="button" class="boton secundario">Sincronizar ahora</button>
      <button type="button" class="boton secundario">Dejar de sincronizar</button></div>`);
    const [ahora, salir] = fila.querySelectorAll("button");
    ahora.onclick = async () => {
      ahora.disabled = true; ahora.textContent = "Sincronizando…";
      const r = await Sync.sincronizar();
      if (r === "bajo") { p.cerrar(); aplicarAjustes(); dibujar(); return; }
      pintar();
    };
    salir.onclick = () => {
      p.cerrar();
      abrirPanel("¿Dejar de sincronizar?", q => {
        q.texto("Tus datos siguen en este aparato. Los cambios que hagas desde ahora ya no se van a pasar a tus otros aparatos.");
        const borrar = crear(`<label class="chico" style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox"> Borrar también mi copia de la nube</label>`);
        q.cuerpo.appendChild(borrar);
        q.zonaError();
        q.botones({
          textoGuardar: "Dejar de sincronizar",
          async guardar() {
            try {
              if (borrar.querySelector("input").checked) await Sync.borrarCopia();
              await Sync.salir();
              q.cerrar();
            } catch (e) { q.error("No se pudo conectar. Probá de nuevo con internet."); }
          },
        });
      });
    };
    caja.appendChild(fila);
  }
  pintar();
}


// =====================================================================
// Recuadro "Actualización nueva"
// =====================================================================

function mostrarNovedades() {
  if (Datos.ajuste("versionVista", null) === VERSION_APP) return;
  abrirPanel("Actualización nueva · versión " + VERSION_APP, p => {
    p.cuerpo.appendChild(crear(`<ul class="novedades">${NOVEDADES.map(n => `<li>${esc(n)}</li>`).join("")}</ul>`));
    p.cuerpo.appendChild(crear(`<div class="aviso-actualizacion">
      <b>Se actualizó sola</b>
      <span>MyFolio se actualiza automáticamente y casi no ocupa espacio en tu teléfono. Tus datos siguen igual.</span>
    </div>`));
    const listo = crear(`<button type="button" class="boton ancho">¡Entendido!</button>`);
    listo.onclick = () => p.cerrar();
    p.cuerpo.appendChild(listo);
  });
  Datos.guardarAjuste("versionVista", VERSION_APP);
}


// =====================================================================
// Instalar como app
// =====================================================================

let pedidoInstalar = null;   // Chrome avisa cuando la app se puede instalar

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();          // en vez del cartel de Chrome, mostramos el nuestro
  pedidoInstalar = e;
  mostrarAvisoInstalar();
});
window.addEventListener("appinstalled", () => {
  pedidoInstalar = null;
  mostrarAvisoInstalar();
});

function mostrarAvisoInstalar() {
  const aviso = document.getElementById("instalar");
  if (!aviso) return;          // todavía no se entró a la app
  const mostrar = pedidoInstalar && !Datos.ajuste("ocultarInstalar", false);
  aviso.classList.toggle("oculto", !mostrar);
  document.getElementById("instalar-si").onclick = async () => {
    pedidoInstalar.prompt();
    await pedidoInstalar.userChoice;
    pedidoInstalar = null;
    mostrarAvisoInstalar();
  };
  document.getElementById("instalar-no").onclick = () => {
    Datos.guardarAjuste("ocultarInstalar", true);
    mostrarAvisoInstalar();
  };
}

// El "ayudante" (sw.js) solo funciona cuando la app está publicada en internet
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js");
}


// =====================================================================
// Arranque: animación -> crear perfil (primera vez) o PIN -> app
// =====================================================================
Datos.cargar();
aplicarAjustes();
(async () => {
  await Sync.alIniciar(preguntarQueDatos);   // si volvés de Google, trae o sube los datos
  aplicarAjustes();
  mostrarAnimacion(() => {
    const perfil = Datos.perfil();
    if (perfil) pantallaPin(perfil);
    else pantallaCrearPerfil();
  });
})();

// Al volver a la app (o al recuperar internet) se pone al día con los otros aparatos
function ponerseAlDia() {
  if (!Sync.conectado()) return;
  Sync.sincronizar().then(r => {
    if (r === "bajo" && document.getElementById("pestanas")) { aplicarAjustes(); dibujar(); }
  });
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") ponerseAlDia(); });
addEventListener("online", ponerseAlDia);
setInterval(ponerseAlDia, 60000);
