import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  allowAbsoluteUrls: false,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Share only an in-flight request. A later write gets a fresh masked token.
let csrfRequest;
function csrfToken() {
  csrfRequest ??= api.get('/auth/csrf')
    .then(({ data }) => {
      if (!data?.token) throw new Error('Missing CSRF token');
      return data.token;
    })
    .finally(() => { csrfRequest = undefined; });
  return csrfRequest;
}

api.interceptors.request.use(
  async (config) => {
    if (!['get', 'head', 'options', 'trace'].includes(config.method)) {
      config.headers['X-XSRF-TOKEN'] = await csrfToken();
    }
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || '';
    if (error.response?.status === 401 && !requestUrl.includes('/auth/login')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
