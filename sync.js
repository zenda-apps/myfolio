// =====================================================================
// MyFolio - sync.js (sincronización con Google, opcional)
// Guarda una copia de los datos en el servidor de Zenda (Supabase) para
// ver lo mismo en el celular y en la PC. Sin cuenta, MyFolio sigue
// funcionando igual que siempre, solo en este aparato.
//
// Cómo funciona, en simple:
//  - Entrás con Google una vez. El aparato guarda tu "sesión".
//  - Cada vez que cambiás algo, a los pocos segundos se sube la copia.
//  - Cuando abrís la app (o volvés a ella), se fija si en otro aparato
//    hubo cambios más nuevos y, si los hay, los baja.
// =====================================================================

const Sync = (() => {
  // La dirección del servidor y su clave PÚBLICA (está hecha para ir dentro
  // de la app; los datos los protegen las reglas: cada uno ve solo lo suyo).
  const URL_SERVIDOR = "https://kfllwmkluyyilnqarvpp.supabase.co";
  const CLAVE_PUBLICA = "sb_publishable_RjuVu9aKdmQiLH8GdlCUww_YLx7d_3y";

  const CLAVE_SESION = "myfolio-sesion";   // { access_token, refresh_token, expires_at, email, nombre }
  const CLAVE_ESTADO = "myfolio-sync";     // { ultimaSync, pendiente }

  let sesion = leer(CLAVE_SESION);
  let estado = leer(CLAVE_ESTADO) || { ultimaSync: null, pendiente: false };
  let espera = null;          // para no subir en cada tecla
  let ocupado = false;
  let importando = false;   // mientras se trae la copia de la nube, no se vuelve a subir
  const avisos = [];          // funciones que quieren enterarse de cambios de estado

  function leer(clave) {
    try { return JSON.parse(localStorage.getItem(clave)); } catch (e) { return null; }
  }
  function guardarSesion(s) {
    sesion = s;
    if (s) localStorage.setItem(CLAVE_SESION, JSON.stringify(s));
    else localStorage.removeItem(CLAVE_SESION);
    avisar();
  }
  function guardarEstado() {
    localStorage.setItem(CLAVE_ESTADO, JSON.stringify(estado));
    avisar();
  }
  function avisar() { avisos.forEach(f => { try { f(); } catch (e) {} }); }

  // ---------- Entrar / salir ----------

  /** Lleva a la pantalla de Google. Al volver, la app sigue sola. */
  function entrarConGoogle() {
    const volverA = location.origin + location.pathname;
    location.href = `${URL_SERVIDOR}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(volverA)}`;
  }

  /** Si venimos de Google, la dirección trae la sesión: la guardamos. */
  async function tomarSesionDeLaDireccion() {
    if (!location.hash.includes("access_token=")) return false;
    const p = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, "", location.pathname + location.search);   // limpia la dirección
    const s = {
      access_token: p.get("access_token"),
      refresh_token: p.get("refresh_token"),
      expires_at: Number(p.get("expires_at")) || Math.floor(Date.now() / 1000) + Number(p.get("expires_in") || 3600),
    };
    try {
      const r = await fetch(`${URL_SERVIDOR}/auth/v1/user`, { headers: cabeceras(s.access_token) });
      const u = await r.json();
      s.email = u.email || "";
      s.nombre = (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || "";
    } catch (e) { /* sin nombre igual sirve */ }
    estado = { ultimaSync: null, pendiente: false, recienConectado: true };
    guardarEstado();
    guardarSesion(s);
    return true;
  }

  async function salir() {
    if (sesion) {
      try { await fetch(`${URL_SERVIDOR}/auth/v1/logout`, { method: "POST", headers: cabeceras(sesion.access_token) }); }
      catch (e) {}
    }
    estado = { ultimaSync: null, pendiente: false };
    guardarEstado();
    guardarSesion(null);
  }

  // ---------- Conversar con el servidor ----------

  function cabeceras(token) {
    return { apikey: CLAVE_PUBLICA, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  }

  /** Devuelve un permiso válido (lo renueva si está por vencer). */
  async function token() {
    if (!sesion) throw new Error("sin sesión");
    if (sesion.expires_at - 60 > Date.now() / 1000) return sesion.access_token;
    const r = await fetch(`${URL_SERVIDOR}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: CLAVE_PUBLICA, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: sesion.refresh_token }),
    });
    if (!r.ok) {
      if (r.status === 400 || r.status === 401) { guardarSesion(null); estado.vencida = true; guardarEstado(); }
      throw new Error("no se pudo renovar la sesión");
    }
    const n = await r.json();
    guardarSesion({ ...sesion, access_token: n.access_token, refresh_token: n.refresh_token,
                    expires_at: n.expires_at || Math.floor(Date.now() / 1000) + n.expires_in });
    return sesion.access_token;
  }

  /** La copia que está en el servidor: { contenido, actualizado } o null. */
  async function bajar() {
    const r = await fetch(`${URL_SERVIDOR}/rest/v1/datos_usuario?select=contenido,actualizado`, { headers: cabeceras(await token()) });
    if (!r.ok) throw new Error("no se pudo leer");
    const filas = await r.json();
    return filas[0] || null;
  }

  /** Sube la copia de este aparato y anota la hora del servidor. */
  async function subir() {
    const r = await fetch(`${URL_SERVIDOR}/rest/v1/datos_usuario?on_conflict=user_id`, {
      method: "POST",
      headers: { ...cabeceras(await token()), Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({ contenido: JSON.parse(Datos.exportar()), actualizado: new Date().toISOString() }),
    });
    if (!r.ok) throw new Error("no se pudo guardar");
    const [fila] = await r.json();
    estado.ultimaSync = fila.actualizado;
    estado.pendiente = false;
    estado.error = null;
    guardarEstado();
  }

  function usarCopia(fila) {
    importando = true;
    try { Datos.importar(JSON.stringify(fila.contenido)); } finally { importando = false; }
    estado.ultimaSync = fila.actualizado;
    estado.pendiente = false;
    estado.error = null;
    guardarEstado();
  }

  // ---------- Lo que usa la app ----------

  /** Se llama cada vez que se guarda algo: sube la copia a los pocos segundos. */
  function hayCambios() {
    if (!sesion || importando) return;
    estado.pendiente = true;
    guardarEstado();
    clearTimeout(espera);
    espera = setTimeout(() => sincronizar().catch(() => {}), 2000);
  }

  /**
   * Pone al día este aparato y el servidor.
   * Devuelve "bajo" si trajo datos de otro aparato (hay que redibujar).
   */
  async function sincronizar() {
    if (!sesion || ocupado || !navigator.onLine) return null;
    ocupado = true;
    try {
      const fila = await bajar();
      const hayNuevoAfuera = fila && (!estado.ultimaSync || new Date(fila.actualizado) > new Date(estado.ultimaSync));
      if (hayNuevoAfuera && !estado.pendiente) { usarCopia(fila); return "bajo"; }
      if (estado.pendiente || !fila) { await subir(); return "subio"; }
      return null;
    } catch (e) {
      estado.error = "Sin conexión con el servidor. Se reintenta solo.";
      guardarEstado();
      return null;
    } finally {
      ocupado = false;
    }
  }

  /**
   * Al abrir la app. Si recién volvimos de Google, decide qué datos usar.
   * preguntar(opciones) se usa solo si este aparato y la nube tienen datos distintos.
   */
  async function alIniciar(preguntar) {
    await tomarSesionDeLaDireccion();
    if (!sesion) return;
    if (!estado.recienConectado) return sincronizar();
    delete estado.recienConectado;
    guardarEstado();
    let fila = null;
    try { fila = await bajar(); } catch (e) { estado.error = "No se pudo conectar. Se reintenta solo."; guardarEstado(); return; }
    const tengoDatos = !!Datos.perfil();
    if (fila && !tengoDatos) return usarCopia(fila);                 // aparato nuevo: trae todo
    if (!fila) { if (tengoDatos) await subir(); return; }            // primera vez en la nube
    const eleccion = await preguntar();                              // los dos tienen datos
    if (eleccion === "nube") usarCopia(fila);
    else if (eleccion === "aparato") await subir();
    else { estado.recienConectado = true; guardarEstado(); }        // lo cerró sin elegir: se pregunta la próxima vez
  }

  /** Borra la copia guardada en el servidor (los datos de este aparato quedan). */
  async function borrarCopia() {
    const r = await fetch(`${URL_SERVIDOR}/rest/v1/datos_usuario?actualizado=not.is.null`, {
      method: "DELETE", headers: cabeceras(await token()),
    });
    if (!r.ok) throw new Error("no se pudo borrar");
  }

  function conectado() { return !!sesion; }
  function cuenta() { return sesion ? (sesion.email || sesion.nombre || "tu cuenta de Google") : null; }
  function info() { return { ...estado }; }
  function alCambiar(f) { avisos.push(f); }

  return { entrarConGoogle, salir, borrarCopia, alIniciar, sincronizar, hayCambios, conectado, cuenta, info, alCambiar };
})();
