"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import styles from "./AuthForm.module.css";

type Props = {
  mode: "login" | "signup";
};

export default function AuthForm({ mode }: Props) {
  const isSignup = mode === "signup";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (isSignup && !name.trim()) {
      setError("Please enter your full name.");
      return;
    }

    if (isSignup && password.length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }

    if (isSignup && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const result = isSignup
        ? await authClient.signUp.email({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
          })
        : await authClient.signIn.email({
            email: email.trim().toLowerCase(),
            password,
            rememberMe: true,
          });

      if (result.error) {
        setError(
          result.error.status === 429
            ? "Too many attempts. Please try again later."
            : isSignup
              ? "Unable to create account. Check your details or try logging in."
              : "Unable to log in. Check your email and password."
        );
        return;
      }

      window.location.replace("/");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 10L12 3L21 10M5 9V21H19V9M9 21V13H15V21" />
          </svg>

          <span>bAIkilah</span>
        </div>
      </header>

      <section className={styles.card}>
        <div className={styles.intro}>
          <h1>
            {isSignup ? "Create your account" : "Welcome back"}
          </h1>

          <p>
            {isSignup
              ? "Start your smart property inspection journey."
              : "Log in to manage your property inspections."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          {isSignup && (
            <label className={styles.field}>
              Full name
              <input
                type="text"
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                maxLength={100}
                required
              />
            </label>
          )}

          <label className={styles.field}>
            Email address
            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              maxLength={254}
              required
            />
          </label>

          <label className={styles.field}>
            Password
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={
                isSignup ? "new-password" : "current-password"
              }
              minLength={isSignup ? 12 : undefined}
              maxLength={128}
              required
            />
          </label>

          {isSignup && (
            <label className={styles.field}>
              Confirm password
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Confirm your password"
                value={confirmPassword}
                onChange={(e) =>
                  setConfirmPassword(e.target.value)
                }
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </label>
          )}

          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(e) =>
                setShowPassword(e.target.checked)
              }
            />
            Show password
          </label>

          {isSignup && (
            <p className={styles.hint}>
              Use at least 12 characters for your password.
            </p>
          )}

          {error && (
            <div role="alert" className={styles.error}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className={styles.submit}
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : isSignup
                ? "Create account"
                : "Log in"}
          </button>
        </form>

        <div className={styles.footer}>
          {isSignup
            ? "Already have an account? "
            : "Don't have an account? "}

          <Link href={isSignup ? "/login" : "/signup"}>
            {isSignup ? "Log in" : "Sign up"}
          </Link>
        </div>
      </section>

      <p className={styles.copyright}>
        bAIkilah — Smart Property Inspection
      </p>
    </main>
  );
}
