import * as SecureStore from "expo-secure-store";

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const TOKEN_KEY = "kanvu_token";

// Obtener token almacenado
export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

// Eliminar token almacenado
export async function clearToken() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

// Realizar peticiones a la API
async function request(endpoint, options = {}) {
  if (!API_URL) {
    throw new Error("La dirección de la API no está configurada.");
  }

  const { authenticated = true, ...fetchOptions } = options;
  const token = authenticated ? await getToken() : null;
  let response;

  try {
    response = await fetch(`${API_URL.replace(/\/+$/, "")}${endpoint}`, {
      ...fetchOptions,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...fetchOptions.headers,
      },
    });
  } catch {
    throw new Error("No se pudo establecer conexión con Kanvu.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && authenticated) {
      await clearToken();
    }

    const error = new Error(
      data?.message || `Error del servidor (${response.status})`
    );
    error.status = response.status;
    throw error;
  }

  return data;
}

// Comprobar funcionamiento de la API
export async function checkConnection() {
  return request("/health", { authenticated: false });
}

// Iniciar sesión
export async function login(email, password) {
  const data = await request("/login", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify({ email, password, device_name: "Kanvu Mobile" }),
  });

  if (!data?.token) {
    throw new Error("El servidor no devolvió un token.");
  }

  await SecureStore.setItemAsync(TOKEN_KEY, data.token);
  return data.user;
}

// Obtener datos del estudiante
export async function getUser() {
  const data = await request("/me");
  return data.user;
}

// Cerrar sesión
export async function logout() {
  try {
    await request("/logout", { method: "POST" });
  } catch (error) {
    if (error.status !== 401) throw error;
  }
  await clearToken();
}

// Consultar citas del estudiante (incluye historial)
export async function getAppointments() {
  const data = await request("/appointments");
  if (!Array.isArray(data?.appointments)) {
    throw new Error("El servidor no devolvió una lista de citas válida.");
  }
  return data.appointments;
}

// Consultar horarios disponibles de una fecha (AAAA-MM-DD)
export async function getAvailability(date) {
  const data = await request(
    `/appointments/availability?date=${encodeURIComponent(date)}`
  );
  if (!Array.isArray(data?.slots)) {
    throw new Error("El servidor no devolvió horarios válidos.");
  }
  return data.slots;
}

// Solicitar una cita psicológica
export async function createAppointment(appointment) {
  const data = await request("/appointments", {
    method: "POST",
    body: JSON.stringify(appointment),
  });
  if (!data?.appointment?.id) {
    throw new Error("No se pudo confirmar el registro. Consulta tus citas antes de reintentar.");
  }
  return data;
}

// Cancelar una cita del estudiante
export async function cancelAppointment(id) {
  return request(`/appointments/${encodeURIComponent(id)}/cancel`, {
    method: "PATCH",
  });
}

export async function forgotPassword(email) {
  return request("/forgot-password", {
    method: "POST",
    authenticated: false,
    body: JSON.stringify({
      email: email.trim(),
    }),
  });
}