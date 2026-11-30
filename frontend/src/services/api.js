import axios from 'axios';
console.log(import.meta.env.VITE_API_BASE_URL);
console.log("hello");
// All API calls go through this single Axios instance.
const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach the JWT token to every request automatically
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('hackguard_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Normalize error responses so every catch() gets { message, status }
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const normalized = {
      status: error.response?.status || 500,
      message:
        error.response?.data?.message ||
        error.message ||
        'An unexpected error occurred.',
      isNetworkError: !error.response,
    };
    return Promise.reject(normalized);
  }
);

export default apiClient;
