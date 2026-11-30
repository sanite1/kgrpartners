import Axios, {
  type AxiosInstance,
  type AxiosError,
  type InternalAxiosRequestConfig,
} from "axios";
import { useAuthStore } from "./stores/auth.store";
import { getModule } from "./helpers/getModule";

const API_URL = import.meta.env.VITE_API_URL;

export const axios: AxiosInstance = Axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json", Accept: "application/json" },
});

// ONE refresh at a time, shared by everyone who needs it. Used both
// ahead of expiry (request interceptor) and after a 401 (response
// interceptor), so a dashboard firing twelve requests never triggers
// twelve failures followed by twelve retries.
let refreshing: Promise<string> | null = null;
const refreshAccessToken = (): Promise<string> => {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = localStorage.getItem("app_refresh_token");
      if (!refreshToken) throw new Error("No refresh token");
      // raw Axios: skip interceptors
      const res = await Axios.post(
        `${API_URL}/api/auth/refresh`,
        { token: refreshToken },
        {
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
        },
      );
      const newAccessToken: string = res.data?.data?.accessToken;
      if (!newAccessToken)
        throw new Error("No accessToken in refresh response");
      localStorage.setItem("app_token", newAccessToken);
      // same user, new token: keep the query cache (setAuth would clear it)
      useAuthStore.setState({ token: newAccessToken });
      return newAccessToken;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
};

// seconds-since-epoch expiry read from the JWT payload; 0 when unreadable
const tokenExpiry = (token: string): number => {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return Number((JSON.parse(json) as { exp?: number }).exp) || 0;
  } catch {
    return 0;
  }
};
const EXPIRY_MARGIN_S = 60;

// 401s from these endpoints are credential failures, not expired sessions;
// they must reach the caller instead of triggering the refresh flow
const AUTH_PATHS = ["/api/auth/login", "/api/auth/refresh"];

const forceLogout = () => {
  localStorage.removeItem("app_token");
  localStorage.removeItem("app_user");
  localStorage.removeItem("app_refresh_token");
  useAuthStore.getState().logout();
  if (getModule() === "admin") {
    // only the admin module has /login; platform never navigates away.
    // compare pathname only, otherwise /login?redirect=... re-nests itself
    if (window.location.pathname === "/login") return;
    const currentPath = window.location.pathname + window.location.search;
    window.location.href = `/login?redirect=${encodeURIComponent(currentPath)}`;
  }
};

// Request interceptor: attach the JWT, renewing it first when it is
// about to expire so the request never goes out with a dead token
axios.interceptors.request.use(async (config) => {
  let token = localStorage.getItem("app_token");
  if (token && !AUTH_PATHS.includes(config.url || "")) {
    const exp = tokenExpiry(token);
    if (exp && exp - Date.now() / 1000 < EXPIRY_MARGIN_S) {
      try {
        token = await refreshAccessToken();
      } catch {
        // fall through: the 401 path below decides whether to sign out
      }
    }
  }
  if (token && config.headers) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor: silent refresh on 401, as a fallback.
// NO envelope unwrapping here.
axios.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };
    if (
      error.response?.status !== 401 ||
      originalRequest._retry ||
      AUTH_PATHS.includes(originalRequest.url || "")
    ) {
      if (
        error.response?.status === 401 &&
        originalRequest.url === "/api/auth/refresh"
      )
        forceLogout();
      return Promise.reject(error);
    }
    if (!localStorage.getItem("app_refresh_token")) {
      forceLogout();
      return Promise.reject(error);
    }
    originalRequest._retry = true;
    try {
      const newAccessToken = await refreshAccessToken();
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return axios(originalRequest);
    } catch (refreshError) {
      forceLogout();
      return Promise.reject(refreshError);
    }
  },
);
