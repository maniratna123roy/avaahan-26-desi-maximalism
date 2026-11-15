// Phase 6: React Hook for API integration
// Usage in React: const api = useIdeathonApi()

import { useState, useCallback, useEffect } from "react";
import IdeathonApiClient from "./api-client.js";

export function useIdeathonApi() {
  const [client] = useState(() => new IdeathonApiClient());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(!!client.token);

  const handleError = useCallback((err) => {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    setError(errorMessage);
    console.error("API Error:", errorMessage);
    return errorMessage;
  }, []);

  const login = useCallback(
    async (adminId, password) => {
      setLoading(true);
      setError(null);
      try {
        await client.login(adminId, password);
        setIsAuthenticated(true);
        return { success: true };
      } catch (err) {
        handleError(err);
        return { success: false, error: err.message };
      } finally {
        setLoading(false);
      }
    },
    [client, handleError],
  );

  const logout = useCallback(() => {
    client.logout();
    setIsAuthenticated(false);
  }, [client]);

  const registerTeam = useCallback(
    async (teamData) => {
      setLoading(true);
      setError(null);
      try {
        const result = await client.registerTeam(teamData);
        return { success: true, data: result };
      } catch (err) {
        const errorMsg = handleError(err);
        return { success: false, error: errorMsg };
      } finally {
        setLoading(false);
      }
    },
    [client, handleError],
  );

  const getTeams = useCallback(
    async (page = 1, limit = 50) => {
      setLoading(true);
      setError(null);
      try {
        const result = await client.getTeams(page, limit);
        return { success: true, data: result };
      } catch (err) {
        handleError(err);
        return { success: false, error: err.message };
      } finally {
        setLoading(false);
      }
    },
    [client, handleError],
  );

  const getStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await client.getStats();
      return { success: true, data: result };
    } catch (err) {
      handleError(err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [client, handleError]);

  const drawLottery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await client.drawLottery();
      return { success: true, data: result };
    } catch (err) {
      handleError(err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [client, handleError]);

  const getAssignments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await client.getAssignments();
      return { success: true, data: result };
    } catch (err) {
      handleError(err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [client, handleError]);

  const exportExcel = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const blob = await client.exportExcel();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ideathon-${new Date().toISOString().split("T")[0]}.xlsx`;
      a.click();
      return { success: true };
    } catch (err) {
      handleError(err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [client, handleError]);

  return {
    client,
    loading,
    error,
    isAuthenticated,
    login,
    logout,
    registerTeam,
    getTeams,
    getStats,
    drawLottery,
    getAssignments,
    exportExcel,
  };
}
