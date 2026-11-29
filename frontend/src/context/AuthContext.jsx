
import React, {
    createContext,
    useContext,
    useEffect,
    useState
} from "react";

import apiClient from "../services/api";

const AuthContext = createContext(null);

function mapRole(role) {
    if (role === "candidate") return "participant";
    return role;
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const restoreSession = async () => {
            const token = localStorage.getItem("hackguard_token");

            if (!token) {
                setLoading(false);
                return;
            }

            try {
                const response = await apiClient.get("/auth/me");

                setUser(response.user);
            } catch (error) {
                localStorage.removeItem("hackguard_token");
                localStorage.removeItem("hackguard_role");
                setUser(null);
            } finally {
                setLoading(false);
            }
        };

        restoreSession();

        // Sync auth state across tabs if another tab logs in or out
        const handleStorage = (e) => {
            if (e.key === "hackguard_token") {
                if (!e.newValue) {
                    setUser(null);
                } else {
                    restoreSession();
                }
            }
        };
        window.addEventListener("storage", handleStorage);
        return () => window.removeEventListener("storage", handleStorage);
    }, []);

    const login = async (email, password) => {
        const response = await apiClient.post("/auth/login", {
            email,
            password
        });

        localStorage.setItem(
            "hackguard_token",
            response.token
        );

        setUser(response.user);

        return response.user;
    };

    const register = async (formData) => {
        const response = await apiClient.post(
            "/auth/signup",
            formData
        );

        localStorage.setItem(
            "hackguard_token",
            response.token
        );

        setUser(response.user);

        return response.user;
    };

    const logout = () => {
        localStorage.removeItem("hackguard_token");
        localStorage.removeItem("hackguard_role");
        localStorage.removeItem("hackguard_active_hackathon");

        setUser(null);
    };

    const updateUser = (updatedUser) => {
        setUser(updatedUser);
    };

    const role = mapRole(user?.role);

    return (
        <AuthContext.Provider
            value={{
                user,
                role,
                login,
                register,
                logout,
                updateUser,
                loading,
                isAuthenticated: Boolean(user)
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            "useAuth must be used within AuthProvider"
        );
    }

    return context;
}
