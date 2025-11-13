// App.js
import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  Platform,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Alert,
  ActivityIndicator,
  StyleSheet,
  ScrollView,
  Image,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  NavigationContainer,
  useFocusEffect,
  useIsFocused,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as ImagePicker from "expo-image-picker";
import { Picker } from "@react-native-picker/picker";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as XLSX from "xlsx";

function LogoTitle({ children }) {
  // children = texto de la pantalla (el "title" de cada Screen)
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Image
        source={require("./assets/logo.png")}
        style={{ width: 50, height: 50, marginRight: 20, marginLeft: 1 }}
        resizeMode="contain"
      />
      <Text style={{ color: "#111827", fontWeight: "800", fontSize: 16 }}>
        {children}
      </Text>
    </View>
  );
}

const Stack = createNativeStackNavigator();

// ⬇️ Cambiado: usar tu IP LAN fija
const DEFAULT_BASE = "http://192.168.1.9:4000";

// ====== API helper ======
function useApi(baseURL, token, setLoading) {
  async function api(path, opts = {}) {
    const headers = {
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    setLoading && setLoading(true);
    try {
      const res = await fetch(baseURL + path, { ...opts, headers });
      const ct = res.headers.get("content-type") || "";
      const data = ct.includes("application/json") ? await res.json() : null;
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      return data?.datos ?? data;
    } finally {
      setLoading && setLoading(false);
    }
  }
  return { api };
}

// ====== Componentes UI pequeños ======
const Input = (p) => (
  <TextInput {...p} style={[s.input, p.style]} placeholderTextColor="#9ca3af" />
);
const Btn = ({ title, onPress }) => (
  <TouchableOpacity onPress={onPress} style={s.btn}>
    <Text style={s.btnText}>{title}</Text>
  </TouchableOpacity>
);
const BtnOutline = ({ title, onPress }) => (
  <TouchableOpacity onPress={onPress} style={s.btnOutline}>
    <Text style={s.btnOutlineText}>{title}</Text>
  </TouchableOpacity>
);

// ====== Pantalla: Login ======
function LoginScreen({ navigation, route }) {
  const [baseURL, setBaseURL] = useState(route.params?.baseURL || DEFAULT_BASE);
  const [usuario, setUsuario] = useState("admin");
  const [contrasena, setContrasena] = useState("admin");
  const [loading, setLoading] = useState(false);
  const { api } = useApi(baseURL, null, setLoading);

  async function login() {
    try {
      const d = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ usuario, contrasena }),
      });
      navigation.replace("Menu", { baseURL, token: d.token });
    } catch (e) {
      Alert.alert("Login", e.message);
    }
  }

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>Metalúrgicas El Imperio</Text>

      <View style={s.card}>
        <Text style={s.h2}>Iniciar sesión</Text>
        <Input
          value={usuario}
          onChangeText={setUsuario}
          placeholder="usuario"
          autoCapitalize="none"
        />
        <Input
          value={contrasena}
          onChangeText={setContrasena}
          placeholder="contraseña"
          secureTextEntry
        />
        {loading ? (
          <ActivityIndicator />
        ) : (
          <Btn title="Entrar" onPress={login} />
        )}
      </View>
    </SafeAreaView>
  );
}

// ====== Pantalla: Menú principal ======
function MenuScreen({ navigation, route }) {
  const { baseURL, token } = route.params;
  const go = (screen) => navigation.navigate(screen, { baseURL, token });

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>Panel administrativo</Text>

      <View style={s.grid}>
        <Btn title="Inventario" onPress={() => go("InventarioLista")} />
        <Btn title="Ventas" onPress={() => go("VentasLista")} />
        <Btn title="Consumo Taller" onPress={() => go("ConsumoLista")} />
        <Btn title="Stock" onPress={() => go("Stock")} />
      </View>

      <BtnOutline
        title="Cerrar sesión"
        onPress={() => navigation.replace("Login", { baseURL })}
      />
    </SafeAreaView>
  );
}

// ====== Inventario: Lista ======
function InventarioLista({ navigation, route }) {
  const { baseURL, token } = route.params;
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState(0); // 👈 bandera de cambios
  const isFocused = useIsFocused();

  const { api } = useApi(baseURL, token, setLoading);

  const cargar = useCallback(async () => {
    try {
      const datos = await api(
        `/api/inventario${q ? `?q=${encodeURIComponent(q)}` : ""}`
      );
      setItems(datos);
    } catch (e) {
      Alert.alert("Inventario", e.message);
    }
  }, [api, q]);

    async function exportarInventario() {
    try {
      await exportToExcel({
        fileName: `Inventario_${ts()}.xlsx`,
        sheetName: "Inventario",
        columns: [
          { header: "ID", key: "id_producto" },
          { header: "Producto", key: "nombre_producto" },
          { header: "Categoría", key: "categoria" },
          { header: "Precio Unitario", key: "precio_unitario", value: (r) => Number(r.precio_unitario || 0) },
          { header: "Stock Actual", key: "stock_inicial", value: (r) => Number(r.stock_inicial || 0) },
          { header: "Stock Mínimo", key: "stock_minimo", value: (r) => Number(r.stock_minimo || 0) },
          { header: "Imagen URL", key: "imagen_url" },
        ],
        data: items,
      });
    } catch (e) {
      Alert.alert("Inventario", `No se pudo exportar: ${e.message}`);
    }
  }

  // Carga inicial una única vez
  useEffect(() => {
    cargar(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  // Al volver a enfocarse y solo si hubo cambios, recarga UNA vez
  useEffect(() => {
    if (isFocused && dirty > 0) {
      cargar();
      setDirty(0); // resetea bandera para no duplicar
    }
  }, [isFocused, dirty, cargar]);

  // callback estable que marca "hay cambios"
  const handleSaved = useCallback(() => setDirty((d) => d + 1), []);

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>Inventario</Text>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Input
          value={q}
          onChangeText={setQ}
          placeholder="Buscar..."
          style={{ flex: 1 }}
        />
        <BtnOutline title="Buscar" onPress={cargar} />
      </View>

      <BtnOutline title="Exportar Excel" onPress={exportarInventario} />

      <Btn
        title="Nuevo producto"
        onPress={() =>
          navigation.navigate("InventarioForm", {
            baseURL,
            token,
            onSaved: handleSaved, // 👈 SOLO marca cambios; no hace fetch aquí
          })
        }
      />

      {loading ? (
        <ActivityIndicator />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => String(it.id_producto)}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          refreshing={loading}
          onRefresh={cargar}
          renderItem={({ item }) => (
            <View style={s.rowCard}>
              {item.imagen_url ? (
                <Image
                  source={{ uri: item.imagen_url }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    marginRight: 10,
                    backgroundColor: "#e5e7eb",
                  }}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    marginRight: 10,
                    backgroundColor: "#e5e7eb",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#6b7280", fontSize: 10 }}>
                    Sin foto
                  </Text>
                </View>
              )}

              <View style={{ flex: 1 }}>
                <Text style={s.title}>{item.nombre_producto}</Text>
                <Text style={s.muted}>
                  Cat: {item.categoria} · ${item.precio_unitario} · Stock:{" "}
                  {item.stock_inicial}
                </Text>
              </View>

              <BtnOutline
                title="Editar"
                onPress={() =>
                  navigation.navigate("InventarioForm", {
                    baseURL,
                    token,
                    item,
                    onSaved: handleSaved,
                  })
                }
              />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

// ====== Inventario: Form (crear/editar) ======
function InventarioForm({ navigation, route }) {
  const { baseURL, token, item, onSaved } = route.params || {};

  const [id_producto, setId] = React.useState(
    item?.id_producto ? String(item.id_producto) : ""
  );
  const [nombre_producto, setNombre] = React.useState(
    item?.nombre_producto || ""
  );
  const [categoria, setCategoria] = React.useState(item?.categoria || "");
  const [precio_unitario, setPrecio] = React.useState(
    item?.precio_unitario ? String(item.precio_unitario) : ""
  );
  const [stock_inicial, setStock] = React.useState(
    item?.stock_inicial ? String(item.stock_inicial) : ""
  );
  const [stock_minimo, setMin] = React.useState(
    item?.stock_minimo ? String(item.stock_minimo) : "3"
  );

  const [loading, setLoading] = React.useState(false);
  const { api } = useApi(baseURL, token, setLoading);

  // --- Estado de imagen local (previa a subir)
  const [localImg, setLocalImg] = React.useState(null); // { uri, name, type }
  const [subiendo, setSubiendo] = React.useState(false);

  // =======================
  // 1) Elegir imagen (galería)
  // =======================
  async function elegirFoto() {
    try {
      // En web, el permiso es no-op, pero no hace daño pedirlo
      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (Platform.OS !== "web" && status !== "granted") {
        Alert.alert(
          "Permiso",
          "Se requiere permiso para acceder a la galería."
        );
        return;
      }

      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });

      if (r.canceled || !r.assets?.length) return;

      const a = r.assets[0];

      // Detecta mime de forma robusta
      const mime =
        a.mimeType ||
        (a.uri?.endsWith(".png")
          ? "image/png"
          : a.uri?.endsWith(".webp")
          ? "image/webp"
          : "image/jpeg");

      // Nombre de archivo sensato
      let name = a.fileName;
      if (!name) {
        const ext = mime.split("/")[1] || "jpg";
        name = `foto_${Date.now()}.${ext}`;
      }

      setLocalImg({ uri: a.uri, name, type: mime });
      console.log("[IMG] selected:", { uri: a.uri, name, mime });
    } catch (e) {
      Alert.alert("Imagen", String(e?.message || e));
    }
  }

  // ==============================
  // 2) Subir imagen a un producto
  // ==============================
  async function subirFotoPara(idProd) {
    if (!localImg) {
      Alert.alert("Imagen", "Primero elige una foto");
      return;
    }
    setSubiendo(true);
    try {
      const fd = new FormData();

      if (Platform.OS === "web") {
        // 🔧 FIX WEB: convertir la URI (blob:/data:) a un Blob y luego a File real
        const resp = await fetch(localImg.uri);
        const blob = await resp.blob();
        const file = new File(
          [blob],
          localImg.name || `foto_${Date.now()}.jpg`,
          {
            type: localImg.type || blob.type || "image/jpeg",
          }
        );
        // En web, FormData requiere un File/Blob, NO un objeto {uri,...}
        fd.append("imagen", file, file.name);
      } else {
        // iOS/Android: RN entiende { uri, name, type }
        fd.append("imagen", {
          uri: localImg.uri,
          name: localImg.name,
          type: localImg.type || "image/jpeg",
        });
      }

      console.log("[UPLOAD] →", `${baseURL}/api/inventario/${idProd}/imagen`);

      const res = await fetch(`${baseURL}/api/inventario/${idProd}/imagen`, {
        method: "POST",
        // ❗ NO pongas Content-Type manual. Deja que fetch lo calcule con el boundary.
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.log("[UPLOAD] error", res.status, data);
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      console.log("[UPLOAD] OK url:", data?.datos?.imagen_url);

      // Si quieres “refrescar” la foto mostrada al editar:
      // setLocalImg(null);

      if (typeof onSaved === "function") onSaved(); // marcar que hubo cambios para recargar la lista al volver
    } catch (e) {
      Alert.alert("Imagen", String(e?.message || e));
    } finally {
      setSubiendo(false);
    }
  }

  // ==========================================
  // 3) Guardar (crear/editar) + subir imagen
  // ==========================================
  async function guardar() {
    try {
      const body = {
        id_producto: id_producto ? Number(id_producto) : undefined,
        nombre_producto,
        categoria,
        precio_unitario: Number(precio_unitario || 0),
        stock_inicial: Number(stock_inicial || 0),
        stock_minimo: Number(stock_minimo || 3),
        // imagen_url se gestiona por la ruta /:id/imagen
      };

      // 🔧 FIX BUG: no sobrescribas la variable savedId con "const" dentro del else
      // porque quedaba undefined y nunca se subía la imagen al crear.
      let savedId = item?.id_producto;

      if (item) {
        await api(`/api/inventario/${item.id_producto}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
        savedId = item.id_producto;
      } else {
        const creado = await api("/api/inventario", {
          method: "POST",
          body: JSON.stringify(body),
        });
        // useApi devuelve data?.datos ?? data
        savedId = creado?.id_producto ?? creado?.datos?.id_producto;
        if (!savedId) {
          console.warn("[GUARDAR] No llegó id del creado. Respuesta:", creado);
        }
      }

      // Sube la imagen si se eligió y ya tenemos ID
      if (localImg && savedId != null) {
        await subirFotoPara(savedId);
      }

      Alert.alert("OK", "Guardado");
      if (typeof onSaved === "function") onSaved();
      navigation.goBack();
    } catch (e) {
      Alert.alert("Inventario", String(e?.message || e));
    }
  }

  async function borrar() {
    try {
      await api(`/api/inventario/${item.id_producto}`, { method: "DELETE" });
      Alert.alert("OK", "Eliminado");
      if (typeof onSaved === "function") onSaved();
      navigation.goBack();
    } catch (e) {
      Alert.alert("Inventario", String(e?.message || e));
    }
  }

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>{item ? "Editar" : "Nuevo"} producto</Text>
      <ScrollView contentContainerStyle={{ gap: 8 }}>
        {!item && (
          <Input
            value={id_producto}
            onChangeText={setId}
            placeholder="ID (vacío = auto)"
          />
        )}
        <Input
          value={nombre_producto}
          onChangeText={setNombre}
          placeholder="Nombre Producto"
        />
        <Input
          value={categoria}
          onChangeText={setCategoria}
          placeholder="Categoría (ej: Categoría 1)"
        />
        <Input
          value={precio_unitario}
          onChangeText={setPrecio}
          placeholder="Precio Unitario"
          keyboardType="numeric"
        />
        <Input
          value={stock_inicial}
          onChangeText={setStock}
          placeholder="Stock Inicial"
          keyboardType="numeric"
        />
        <Input
          value={stock_minimo}
          onChangeText={setMin}
          placeholder="Stock Mínimo"
          keyboardType="numeric"
        />

        {/* ====== Zona de imagen ====== */}
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            alignItems: "center",
            marginTop: 6,
          }}
        >
          <BtnOutline title="Elegir foto" onPress={elegirFoto} />
          {localImg ? (
            <Image
              source={{ uri: localImg.uri }}
              style={{ width: 56, height: 56, borderRadius: 8 }}
            />
          ) : item?.imagen_url ? (
            <Image
              source={{ uri: item.imagen_url }}
              style={{ width: 56, height: 56, borderRadius: 8 }}
            />
          ) : null}
        </View>

        {/* En edición, permitir subir sin tocar otros campos */}
        {item && localImg ? (
          subiendo ? (
            <ActivityIndicator />
          ) : (
            <Btn
              title="Subir foto"
              onPress={() => subirFotoPara(item.id_producto)}
            />
          )
        ) : null}

        {loading ? (
          <ActivityIndicator />
        ) : (
          <Btn title="Guardar" onPress={guardar} />
        )}
        {item && <BtnOutline title="Borrar" onPress={borrar} />}
      </ScrollView>
    </SafeAreaView>
  );
}

// ====== Ventas: Lista ======
function VentasLista({ navigation, route }) {
  const { baseURL, token } = route.params;
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState(0);
  const isFocused = useIsFocused();

  const { api } = useApi(baseURL, token, setLoading);

  const cargar = useCallback(async () => {
    try {
      const datos = await api("/api/ventas"); // ahora cada item trae imagen_url
      setItems(datos);
    } catch (e) {
      Alert.alert("Ventas", e.message);
    }
  }, [api]);
    async function exportarVentas() {
    try {
      await exportToExcel({
        fileName: `Ventas_${ts()}.xlsx`,
        sheetName: "Ventas",
        columns: [
          { header: "ID Venta", key: "id" },
          { header: "Fecha", key: "fecha" },
          { header: "ID Producto", key: "id_producto" },
          { header: "Producto", key: "nombre_producto" },
          { header: "Cantidad", key: "cantidad_vendida", value: (r) => Number(r.cantidad_vendida || 0) },
          { header: "Total Venta", key: "total_venta", value: (r) => Number(r.total_venta || 0) },
          { header: "Observaciones", key: "observaciones" },
          { header: "Imagen URL", key: "imagen_url" },
        ],
        data: items,
      });
    } catch (e) {
      Alert.alert("Ventas", `No se pudo exportar: ${e.message}`);
    }
  }


  useEffect(() => {
    cargar(); /* eslint-disable-line react-hooks/exhaustive-deps */
  }, []);
  useEffect(() => {
    if (isFocused && dirty > 0) {
      cargar();
      setDirty(0);
    }
  }, [isFocused, dirty, cargar]);

  const handleSaved = useCallback(() => setDirty((d) => d + 1), []);

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>Ventas</Text>

      <BtnOutline title="Exportar Excel" onPress={exportarVentas} />

      <Btn
        title="Registrar venta"
        onPress={() =>
          navigation.navigate("VentaForm", {
            baseURL,
            token,
            onSaved: handleSaved,
          })
        }
      />

      {loading ? (
        <ActivityIndicator />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => String(it.id)}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          refreshing={loading}
          onRefresh={cargar}
          renderItem={({ item }) => (
            <View style={s.rowCard}>
              {/* Miniatura del producto */}
              {item.imagen_url ? (
                <Image
                  source={{ uri: item.imagen_url }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    marginRight: 10,
                    backgroundColor: "#e5e7eb",
                  }}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    marginRight: 10,
                    backgroundColor: "#e5e7eb",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#6b7280", fontSize: 10 }}>
                    Sin foto
                  </Text>
                </View>
              )}

              <View style={{ flex: 1 }}>
                <Text style={s.title}>{item.nombre_producto}</Text>
                <Text style={s.muted}>
                  {item.fecha} · Cant: {item.cantidad_vendida} · $
                  {item.total_venta}
                </Text>
                {item.observaciones ? (
                  <Text style={s.muted}>Obs: {item.observaciones}</Text>
                ) : null}
              </View>

              <BtnOutline
                title="Borrar"
                onPress={async () => {
                  try {
                    await api(`/api/ventas/${item.id}`, { method: "DELETE" });
                    cargar(); // refresca en el momento
                  } catch (e) {
                    Alert.alert("Ventas", e.message);
                  }
                }}
              />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

// ====== Ventas: Form (selector + parser robusto + autocalc) ======
function VentaForm({ navigation, route }) {
  const { baseURL, token, onSaved } = route.params;
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10)); // YYYY-MM-DD
  const [id_producto, setIdProducto] = useState(""); // string para Picker
  const [cantidad_vendida, setCantidad] = useState("");
  const [total_venta, setTotal] = useState("");
  const [observaciones, setObs] = useState("");
  const [loading, setLoading] = useState(false);
  const { api } = useApi(baseURL, token, setLoading);

  // Productos para el combo
  const [productos, setProductos] = useState([]); // [{id_producto,nombre_producto,imagen_url,precio_unitario}]
  const [cargandoProductos, setCargandoProductos] = useState(false);

  // Vista previa
  const [prevProducto, setPrevProducto] = useState(null); // {nombre_producto, imagen_url, precio_unitario}

  // --- helper: normaliza data de useApi (array o {datos:[]}) ---
  const normalize = (resp) => {
    if (Array.isArray(resp)) return resp;
    if (resp && Array.isArray(resp.datos)) return resp.datos;
    return [];
  };

  // --- helper: parser numérico que acepta "1.234,56" o "1234.56" ---
  const toNumber = (v) => {
    if (v === undefined || v === null) return NaN;
    const s = String(v).trim();
    if (!s) return NaN;
    // quita separadores de miles (.) y cambia coma decimal por punto
    const clean = s.replace(/\./g, "").replace(",", ".");
    return Number(clean);
  };

  // Cargar opciones del selector (incluyendo precio_unitario)
  useEffect(() => {
    (async () => {
      setCargandoProductos(true);
      try {
        // intenta opciones livianas; si no existen, cae al listado completo
        let resp = await api("/api/inventario/opciones");
        let lista = normalize(resp);
        if (!lista.length) {
          resp = await api("/api/inventario");
          lista = normalize(resp);
        }
        setProductos(
          (lista || []).map((p) => ({
            id_producto: p.id_producto,
            nombre_producto: p.nombre_producto,
            imagen_url: p.imagen_url || null,
            precio_unitario: Number(p.precio_unitario) || 0,
          }))
        );
      } catch (e) {
        Alert.alert("Ventas", e.message);
      } finally {
        setCargandoProductos(false);
      }
    })();
  }, []);

  // Vista previa al cambiar selección (desde la lista en memoria)
  useEffect(() => {
    if (!id_producto) {
      setPrevProducto(null);
      return;
    }
    const p = productos.find(
      (px) => String(px.id_producto) === String(id_producto)
    );
    if (p) {
      setPrevProducto({
        nombre_producto: p.nombre_producto,
        imagen_url: p.imagen_url || null,
        precio_unitario: p.precio_unitario,
      });
    } else {
      setPrevProducto(null);
    }
  }, [id_producto, productos]);

  async function guardar() {
    try {
      // Validaciones robustas
      const idNum = parseInt(id_producto, 10);
      if (!idNum || Number.isNaN(idNum)) {
        Alert.alert("Ventas", "Selecciona un producto del listado.");
        return;
      }

      const qty = toNumber(cantidad_vendida);
      if (!qty || Number.isNaN(qty) || qty <= 0) {
        Alert.alert(
          "Ventas",
          "Ingresa una cantidad válida (> 0). Acepta coma o punto decimal."
        );
        return;
      }

      // Si el total está vacío o inválido, lo calculamos: qty * precio_unitario
      let total = toNumber(total_venta);
      if (Number.isNaN(total) || total < 0) {
        const p = productos.find((px) => px.id_producto === idNum);
        if (p && p.precio_unitario > 0) {
          total = +(qty * p.precio_unitario).toFixed(2);
        } else {
          Alert.alert("Ventas", "Ingresa un total válido (≥ 0).");
          return;
        }
      }

      const payload = {
        fecha,
        id_producto: idNum,
        cantidad_vendida: qty,
        total_venta: total,
        observaciones: observaciones || null,
      };

      console.log("[VENTA] payload →", payload);

      await api("/api/ventas", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      Alert.alert("OK", "Venta registrada");
      if (typeof onSaved === "function") onSaved();
      navigation.goBack();
    } catch (e) {
      // Muestra el error exacto que devolvió el backend
      Alert.alert("Ventas", e.message || "No se pudo guardar la venta");
    }
  }

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>Registrar venta</Text>
      <ScrollView contentContainerStyle={{ gap: 8 }}>
        <Input value={fecha} onChangeText={setFecha} placeholder="YYYY-MM-DD" />

        {/* ====== Producto (selector) ====== */}
        <Text style={s.label}>Producto</Text>
        {cargandoProductos ? (
          <ActivityIndicator />
        ) : (
          <View
            style={{
              borderWidth: 1,
              borderColor: "#e5e7eb",
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            <Picker
              selectedValue={id_producto}
              onValueChange={(val) => setIdProducto(val)}
            >
              <Picker.Item label="Seleccione un producto..." value="" />
              {productos.map((p) => (
                <Picker.Item
                  key={p.id_producto}
                  label={`${p.id_producto} · ${p.nombre_producto}`}
                  value={String(p.id_producto)}
                />
              ))}
            </Picker>
          </View>
        )}

        {/* Vista previa del producto */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {prevProducto ? (
            <>
              {prevProducto.imagen_url ? (
                <Image
                  source={{ uri: prevProducto.imagen_url }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    backgroundColor: "#e5e7eb",
                  }}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    backgroundColor: "#e5e7eb",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#6b7280", fontSize: 10 }}>
                    Sin foto
                  </Text>
                </View>
              )}
              <Text style={s.muted}>
                {prevProducto.nombre_producto}
                {prevProducto.precio_unitario
                  ? ` · $${prevProducto.precio_unitario}`
                  : ""}
              </Text>
            </>
          ) : (
            <Text style={s.muted}>
              Seleccione un producto para ver la vista previa
            </Text>
          )}
        </View>

        <Input
          value={cantidad_vendida}
          onChangeText={setCantidad}
          placeholder="Cantidad vendida (acepta 1,5)"
          keyboardType="numeric"
        />
        <Input
          value={total_venta}
          onChangeText={setTotal}
          placeholder="Total venta (vacío = auto)"
          keyboardType="numeric"
        />
        <Input
          value={observaciones}
          onChangeText={setObs}
          placeholder="Observaciones (opcional)"
        />

        {loading ? (
          <ActivityIndicator />
        ) : (
          <Btn title="Guardar" onPress={guardar} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ====== Consumo Taller: Lista ======
function ConsumoLista({ navigation, route }) {
  const { baseURL, token } = route.params;
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState(0);
  const isFocused = useIsFocused();
  const { api } = useApi(baseURL, token, setLoading);

  // Carga consumos + opciones de inventario (para imagen_url y nombre)
  const cargar = useCallback(async () => {
    try {
      const [consumos, opciones] = await Promise.all([
        api("/api/consumo"),
        api("/api/inventario/opciones").catch(() => []),
      ]);

      const invMap = new Map(
        (Array.isArray(opciones) ? opciones : opciones?.datos || []).map(
          (p) => [
            Number(p.id_producto),
            { nombre: p.nombre_producto, imagen_url: p.imagen_url || null },
          ]
        )
      );

      const enriquecidos = (
        Array.isArray(consumos) ? consumos : consumos?.datos || []
      ).map((c) => {
        const info = invMap.get(Number(c.id_producto)) || {};
        return {
          ...c,
          nombre_producto: c.producto || info.nombre || `#${c.id_producto}`,
          imagen_url: info.imagen_url || null,
        };
      });

      setItems(enriquecidos);
    } catch (e) {
      Alert.alert("Consumo", e.message);
    }
  }, [api]);
    async function exportarConsumos() {
    try {
      await exportToExcel({
        fileName: `Consumos_${ts()}.xlsx`,
        sheetName: "Consumos",
        columns: [
          { header: "ID Consumo", key: "id" },
          { header: "Fecha", key: "fecha" },
          { header: "ID Producto", key: "id_producto" },
          // El nombre puede venir como item.producto o lo “enriquecemos” como nombre_producto
          { header: "Producto", key: "nombre_producto", value: (r) => r.nombre_producto || r.producto || `#${r.id_producto}` },
          { header: "Cantidad", key: "cantidad", value: (r) => Number(r.cantidad ?? r.cantidad_vendida ?? 0) },
          { header: "Valor", key: "valor", value: (r) => Number(r.valor ?? r.total_venta ?? 0) },
          { header: "Tableros", key: "tableros", value: (r) => (r.tableros != null ? Number(r.tableros) : "") },
          { header: "Parales", key: "parales", value: (r) => (r.parales != null ? Number(r.parales) : "") },
          { header: "Venta Ref", key: "venta", value: (r) => (r.venta != null ? Number(r.venta) : "") },
          { header: "Imagen URL", key: "imagen_url" },
        ],
        data: items,
      });
    } catch (e) {
      Alert.alert("Consumo", `No se pudo exportar: ${e.message}`);
    }
  }


  // Carga inicial
  useEffect(() => {
    cargar(); // eslint-disable-line react-hooks/exhaustive-deps
  }, []);

  // Recarga al volver del form si marcamos "dirty"
  useEffect(() => {
    if (isFocused && dirty > 0) {
      cargar();
      setDirty(0);
    }
  }, [isFocused, dirty, cargar]);

  // Para que el form marque que hubo cambios
  const handleSaved = useCallback(() => setDirty((d) => d + 1), []);

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>Consumos</Text>

      <BtnOutline title="Exportar Excel" onPress={exportarConsumos} />

      <Btn
        title="Registrar consumo"
        onPress={() =>
          navigation.navigate("ConsumoForm", {
            baseURL,
            token,
            onSaved: handleSaved, // 👈 marcamos dirty cuando guarden
          })
        }
      />

      {loading ? (
        <ActivityIndicator />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => String(it.id)}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          refreshing={loading}
          onRefresh={cargar}
          renderItem={({ item }) => (
            <View style={s.rowCard}>
              {/* Miniatura del producto (si existe en inventario) */}
              {item.imagen_url ? (
                <Image
                  source={{ uri: item.imagen_url }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    marginRight: 10,
                    backgroundColor: "#e5e7eb",
                  }}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    marginRight: 10,
                    backgroundColor: "#e5e7eb",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#6b7280", fontSize: 10 }}>
                    Sin foto
                  </Text>
                </View>
              )}

              <View style={{ flex: 1 }}>
                <Text style={s.title}>{item.nombre_producto}</Text>
                <Text style={s.muted}>
                  {item.fecha} · Cant: {item.cantidad} · ${item.valor}
                </Text>
                {/* Datos opcionales si existen */}
                {item.tableros != null ||
                item.parales != null ||
                item.venta != null ? (
                  <Text style={s.muted}>
                    {item.tableros != null
                      ? `Tableros: ${item.tableros}  `
                      : ""}
                    {item.parales != null ? `Parales: ${item.parales}  ` : ""}
                    {item.venta != null ? `Venta: ${item.venta}` : ""}
                  </Text>
                ) : null}
              </View>

              <BtnOutline
                title="Borrar"
                onPress={async () => {
                  try {
                    await api(`/api/consumo/${item.id}`, { method: "DELETE" });
                    cargar();
                  } catch (e) {
                    Alert.alert("Consumo", e.message);
                  }
                }}
              />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

// ====== Consumo Taller: Form ======
function ConsumoForm({ navigation, route }) {
  const { baseURL, token, onSaved, item } = route.params || {};
  const editMode = !!item;

  // Helpers
  const normalizeNum = (v) => {
    if (v === undefined || v === null) return "";
    return String(v);
  };
  const toNumber = (v) => {
    if (v === undefined || v === null) return NaN;
    const s = String(v).trim();
    if (!s) return NaN;
    return Number(s.replace(/\./g, "").replace(",", "."));
  };

  // Estado (prefill si es edición)
  const [fecha, setFecha] = useState(
    editMode ? item.fecha : new Date().toISOString().slice(0, 10)
  );
  const [id_producto, setIdProducto] = useState(
    editMode ? String(item.id_producto) : ""
  );
  // OJO: item puede venir con cantidad/valor o con cantidad_vendida/total_venta según tu GET
  const cantidadInicial = item?.cantidad ?? item?.cantidad_vendida ?? "";
  const valorInicial = item?.valor ?? item?.total_venta ?? "";

  const [cantidad, setCantidad] = useState(normalizeNum(cantidadInicial));
  const [valor, setValor] = useState(normalizeNum(valorInicial));
  const [observaciones, setObs] = useState(""); // el back de consumo no lo usa, pero lo dejamos por si lo agregas

  const [loading, setLoading] = useState(false);
  const { api } = useApi(baseURL, token, setLoading);

  // Productos para el combo
  const [productos, setProductos] = useState([]); // [{id_producto,nombre_producto,imagen_url,precio_unitario}]
  const [cargandoProductos, setCargandoProductos] = useState(false);
  const [prevProducto, setPrevProducto] = useState(null);

  // Cargar opciones del selector
  useEffect(() => {
    (async () => {
      setCargandoProductos(true);
      try {
        let resp = await api("/api/inventario/opciones");
        let lista = Array.isArray(resp) ? resp : resp?.datos || [];
        if (!lista.length) {
          resp = await api("/api/inventario");
          lista = Array.isArray(resp) ? resp : resp?.datos || [];
        }
        setProductos(
          (lista || []).map((p) => ({
            id_producto: p.id_producto,
            nombre_producto: p.nombre_producto,
            imagen_url: p.imagen_url || null,
            precio_unitario: Number(p.precio_unitario) || 0,
          }))
        );
      } catch (e) {
        Alert.alert("Consumos", e.message);
      } finally {
        setCargandoProductos(false);
      }
    })();
  }, []);

  // Vista previa al cambiar selección
  useEffect(() => {
    if (!id_producto) {
      setPrevProducto(null);
      return;
    }
    const p = productos.find(
      (px) => String(px.id_producto) === String(id_producto)
    );
    if (p) {
      setPrevProducto({
        nombre_producto: p.nombre_producto,
        imagen_url: p.imagen_url || null,
        precio_unitario: p.precio_unitario,
      });
      // Autocalcular valor si está vacío o inválido
      const qty = toNumber(cantidad);
      const tot = toNumber(valor);
      if (
        !Number.isFinite(tot) &&
        Number.isFinite(qty) &&
        p.precio_unitario > 0
      ) {
        setValor(String(+(qty * p.precio_unitario).toFixed(2)));
      }
    } else {
      setPrevProducto(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id_producto, productos]);

  // Si cambian cantidad o producto, y no hay valor válido, autocalcular
  useEffect(() => {
    const p = productos.find(
      (px) => String(px.id_producto) === String(id_producto)
    );
    if (!p) return;
    const qty = toNumber(cantidad);
    const tot = toNumber(valor);
    if (
      !Number.isFinite(tot) &&
      Number.isFinite(qty) &&
      p.precio_unitario > 0
    ) {
      setValor(String(+(qty * p.precio_unitario).toFixed(2)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cantidad]);

  async function guardar() {
    try {
      // Validaciones
      const idNum = parseInt(id_producto, 10);
      if (!idNum || Number.isNaN(idNum)) {
        Alert.alert("Consumos", "Selecciona un producto del listado.");
        return;
      }

      const qty = toNumber(cantidad);
      if (!qty || Number.isNaN(qty) || qty <= 0) {
        Alert.alert("Consumos", "Ingresa una cantidad válida (> 0).");
        return;
      }

      let val = toNumber(valor);
      if (!Number.isFinite(val) || val < 0) {
        // Intentar autocalcular con precio_unitario
        const p = productos.find((px) => px.id_producto === idNum);
        if (p && p.precio_unitario > 0) {
          val = +(qty * p.precio_unitario).toFixed(2);
          setValor(String(val));
        } else {
          Alert.alert("Consumos", "Ingresa un total válido (≥ 0).");
          return;
        }
      }

      // Payload claro para consumo: cantidad/valor
      const payload = {
        fecha,
        id_producto: idNum,
        cantidad: qty,
        valor: val,
        // puedes enviar extras si tu back los usa:
        // tableros, parales, venta,
      };

      console.log("[CONSUMO] payload →", payload);

      if (editMode) {
        // EDITAR (requiere PUT en el backend de consumo)
        await api(`/api/consumo/${item.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        // CREAR
        await api("/api/consumo", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      Alert.alert(
        "OK",
        editMode ? "Consumo actualizado" : "Consumo registrado"
      );

      // Marca dirty en la lista y navega directamente a Consumos
      if (typeof onSaved === "function") onSaved();
      navigation.navigate("ConsumoLista", { baseURL, token });
    } catch (e) {
      Alert.alert(
        "Consumos",
        e?.message ||
          (editMode ? "No se pudo actualizar" : "No se pudo guardar")
      );
    }
  }

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>
        {editMode ? "Editar consumo" : "Registrar consumo"}
      </Text>
      <ScrollView contentContainerStyle={{ gap: 8 }}>
        <Input value={fecha} onChangeText={setFecha} placeholder="YYYY-MM-DD" />

        <Text style={s.label}>Producto</Text>
        {cargandoProductos ? (
          <ActivityIndicator />
        ) : (
          <View
            style={{
              borderWidth: 1,
              borderColor: "#e5e7eb",
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            <Picker
              selectedValue={id_producto}
              onValueChange={(val) => setIdProducto(val)}
            >
              <Picker.Item label="Seleccione un producto..." value="" />
              {productos.map((p) => (
                <Picker.Item
                  key={p.id_producto}
                  label={`${p.id_producto} · ${p.nombre_producto}`}
                  value={String(p.id_producto)}
                />
              ))}
            </Picker>
          </View>
        )}

        {/* Vista previa */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {prevProducto ? (
            <>
              {prevProducto.imagen_url ? (
                <Image
                  source={{ uri: prevProducto.imagen_url }}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    backgroundColor: "#e5e7eb",
                  }}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    backgroundColor: "#e5e7eb",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: "#6b7280", fontSize: 10 }}>
                    Sin foto
                  </Text>
                </View>
              )}
              <Text style={s.muted}>
                {prevProducto.nombre_producto}
                {prevProducto.precio_unitario
                  ? ` · $${prevProducto.precio_unitario}`
                  : ""}
              </Text>
            </>
          ) : (
            <Text style={s.muted}>
              Seleccione un producto para ver la vista previa
            </Text>
          )}
        </View>

        <Input
          value={cantidad}
          onChangeText={setCantidad}
          placeholder="Cantidad (acepta 1,5)"
          keyboardType="numeric"
        />
        <Input
          value={valor}
          onChangeText={setValor}
          placeholder="Total consumo (vacío = auto)"
          keyboardType="numeric"
        />
        <Input
          value={observaciones}
          onChangeText={setObs}
          placeholder="Observaciones (opcional)"
        />

        {loading ? (
          <ActivityIndicator />
        ) : (
          <Btn
            title={editMode ? "Guardar cambios" : "Guardar"}
            onPress={guardar}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// ====== Stock ======
function StockScreen({ route }) {
  const { baseURL, token } = route.params;
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const { api } = useApi(baseURL, token, setLoading);

  async function cargar() {
    try {
      setItems(await api("/api/stock"));
    } catch (e) {
      Alert.alert("Stock", e.message);
    }
  }
  useEffect(() => {
    cargar();
  }, []);

  return (
    <SafeAreaView style={s.container}>
      <Text style={s.h1}>Stock</Text>
      {loading ? (
        <ActivityIndicator />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => String(it.id_producto)}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          renderItem={({ item }) => (
            <View style={s.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{item.nombre_producto}</Text>
                <Text style={s.muted}>
                  Stock: {item.stock_actual} · Mín: {item.stock_minimo}
                </Text>
              </View>
              {item.alerta_reabastecimiento === "SI" && (
                <Text style={{ color: "#dc2626", fontWeight: "800" }}>
                  REABASTECER
                </Text>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{
            headerTitle: (props) => <LogoTitle {...props} />,
            headerTitleAlign: "center",
          }}
        >
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            initialParams={{ baseURL: DEFAULT_BASE }}
            options={{ title: "Login" }}
          />
          <Stack.Screen
            name="Menu"
            component={MenuScreen}
            options={{ title: "Menú" }}
          />
          <Stack.Screen
            name="InventarioLista"
            component={InventarioLista}
            options={{ title: "Inventario" }}
          />
          <Stack.Screen
            name="InventarioForm"
            component={InventarioForm}
            options={{ title: "Producto" }}
          />
          <Stack.Screen
            name="VentasLista"
            component={VentasLista}
            options={{ title: "Ventas" }}
          />
          <Stack.Screen
            name="VentaForm"
            component={VentaForm}
            options={{ title: "Venta" }}
          />
          <Stack.Screen
            name="ConsumoLista"
            component={ConsumoLista}
            options={{ title: "Consumo taller" }}
          />
          <Stack.Screen
            name="ConsumoForm"
            component={ConsumoForm}
            options={{ title: "Consumo" }}
          />
          <Stack.Screen
            name="Stock"
            component={StockScreen}
            options={{ title: "Stock" }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

// ====== estilos ======
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#ffffffff", padding: 16 },
  h1: { fontSize: 22, fontWeight: "800", color: "#111827", marginBottom: 10 },
  h2: { fontSize: 16, fontWeight: "800", color: "#111827", marginBottom: 6 },
  muted: { color: "#6b7280" },
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  rowCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: { fontWeight: "700", color: "#111827" },
  input: {
    backgroundColor: "#f3f4f6",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  btn: {
    backgroundColor: "#2563eb",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginVertical: 6,
  },
  btnText: { color: "#fff", fontWeight: "800" },
  btnOutline: {
    borderWidth: 2,
    borderColor: "#2563eb",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 8,
  },
  btnOutlineText: { color: "#2563eb", fontWeight: "800" },
  grid: { gap: 12, marginVertical: 8 },
});

// Timestamp para nombres de archivo
const ts = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(
    d.getHours()
  )}${p(d.getMinutes())}`;
};

// Exportador genérico a Excel (RN nativo y Web)
async function exportToExcel({ fileName, sheetName, columns, data }) {
  // data: array de objetos
  // columns: [{ header: "Título Columna", key: "prop", value?: (row, i) => any }]
  const rows = data.map((item, idx) => {
    const row = {};
    columns.forEach((col) => {
      const val =
        typeof col.value === "function" ? col.value(item, idx) : item[col.key];
      row[col.header] = val ?? "";
    });
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows, {
    header: columns.map((c) => c.header),
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  if (Platform.OS === "web") {
    const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const blob = new Blob([wbout], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safe = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
    a.download = safe;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } else {
    const wbout = XLSX.write(wb, { bookType: "xlsx", type: "base64" });
    const safe = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
    const uri = FileSystem.cacheDirectory + safe;
    await FileSystem.writeAsStringAsync(uri, wbout, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        dialogTitle: safe,
      });
    }
    return uri; // por si lo quieres usar
  }
}
