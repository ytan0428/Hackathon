"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function LogoutButton() {
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);

    try {
      const result = await authClient.signOut();

      if (result.error) {
        alert("Unable to log out. Please try again.");
        return;
      }

      window.location.replace("/login");
    } catch {
      alert("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      className="logout-btn"
      onClick={handleLogout}
      disabled={loading}
    >
      {loading ? "Logging out..." : "Log out"}
    </button>
  );
}
