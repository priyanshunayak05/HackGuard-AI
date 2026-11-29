import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import BrandLogo from "../../components/brand/BrandLogo";
import Input from "../../components/common/Input";
import Button from "../../components/common/Button";
import apiClient from "../../services/api";
import { useToast } from "../../components/common/Toast";

import { Code2, ArrowRight } from "lucide-react";

export default function RegisterPage() {
    const { toast } = useToast();
    const navigate = useNavigate();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [institution, setInstitution] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        setLoading(true);

        try {
            await apiClient.post("/auth/signup", {
                name,
                email,
                phone,
                password,
                institution
            });

            toast(
                "Registration successful! Please sign in with your new account.",
                "success"
            );

            navigate("/login");

        } catch (err) {
            setError(
                err.message || "Registration failed. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-surface-soft flex flex-col justify-center items-center p-4 sm:p-6">
            <div className="w-full max-w-md space-y-6">

                <div className="text-center space-y-2">
                    <BrandLogo size="lg" className="justify-center" />

                    <h2 className="text-xl font-bold text-graphite">
                        Create HackGuard Account
                    </h2>

                    <p className="text-xs text-muted">
                        Register as a hackathon participant
                    </p>
                </div>

                <div className="bg-surface-white border border-border-subtle rounded-xl p-6 sm:p-8 shadow-subtle">

                    <form onSubmit={handleSubmit} className="space-y-4">

                        <div className="flex items-center gap-2 text-sm font-semibold text-signal-blue">
                            <Code2 className="w-5 h-5" />
                            Participant Registration
                        </div>

                        <Input
                            label="Full Name"
                            placeholder="Your full name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                        />

                        <Input
                            label="Email"
                            type="email"
                            placeholder="you@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />

                        <Input
                            label="Phone Number"
                            type="tel"
                            placeholder="9876543210"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            required
                        />

                        <Input
                            label="College / Institution"
                            placeholder="Your institution"
                            value={institution}
                            onChange={(e) => setInstitution(e.target.value)}
                        />

                        <Input
                            label="Password"
                            type="password"
                            placeholder="Minimum 8 characters"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            minLength={8}
                            required
                        />

                        <Input
                            label="Confirm Password"
                            type="password"
                            placeholder="Re-enter your password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            minLength={8}
                            required
                        />

                        {error && (
                            <p
                                className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-2.5"
                                role="alert"
                            >
                                {error}
                            </p>
                        )}

                        <Button
                            type="submit"
                            variant="primary"
                            className="w-full"
                            loading={loading}
                            icon={ArrowRight}
                            iconPosition="right"
                        >
                            Create Account
                        </Button>

                    </form>
                </div>

                <div className="text-center text-xs text-muted">
                    Already registered?{" "}
                    <Link
                        to="/login"
                        className="text-signal-blue hover:underline font-semibold"
                    >
                        Sign In
                    </Link>
                </div>

                <p className="text-center text-xs text-muted">
                    Admin accounts are created by the platform team only.
                </p>

            </div>
        </div>
    );
}
