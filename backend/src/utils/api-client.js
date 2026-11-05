// Phase 6: Frontend API Client - Use this in React components

class IdeathonApiClient {
  constructor(baseURL = process.env.VITE_API_URL || 'http://localhost:3001/api') {
    this.baseURL = baseURL;
    this.token = localStorage.getItem('ideathon_admin_token');
    this.refreshToken = localStorage.getItem('ideathon_refresh_token');
  }

  setToken(token, refreshToken) {
    this.token = token;
    this.refreshToken = refreshToken;
    localStorage.setItem('ideathon_admin_token', token);
    localStorage.setItem('ideathon_refresh_token', refreshToken);
  }

  clearToken() {
    this.token = null;
    this.refreshToken = null;
    localStorage.removeItem('ideathon_admin_token');
    localStorage.removeItem('ideathon_refresh_token');
  }

  getHeaders(includeAuth = true) {
    const headers = { 'Content-Type': 'application/json' };
    if (includeAuth && this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const response = await fetch(url, {
      ...options,
      headers: this.getHeaders(options.auth !== false),
    });

    if (response.status === 401 && this.refreshToken) {
      await this.refreshAccessToken();
      return this.request(endpoint, options);
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || `API Error: ${response.status}`);
    }

    if (response.status === 204) return null;
    return response.json();
  }

  // Teams API
  async registerTeam(data) {
    return this.request('/teams', {
      method: 'POST',
      body: JSON.stringify(data),
      auth: false,
    });
  }

  async getTeams(page = 1, limit = 50) {
    return this.request(`/teams?page=${page}&limit=${limit}`, { auth: false });
  }

  async getTeam(id) {
    return this.request(`/teams/${id}`, { auth: false });
  }

  async updateTeam(id, data) {
    return this.request(`/teams/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteTeam(id) {
    return this.request(`/teams/${id}`, { method: 'DELETE' });
  }

  async getTeamsCount() {
    return this.request('/teams/count/all', { auth: false });
  }

  // Admin API
  async login(adminId, password) {
    const response = await this.request('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ adminId, password }),
      auth: false,
    });

    this.setToken(response.token, response.refreshToken);
    return response;
  }

  async logout() {
    this.clearToken();
  }

  async refreshAccessToken() {
    try {
      const response = await this.request('/admin/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken: this.refreshToken }),
        auth: false,
      });

      this.token = response.token;
      localStorage.setItem('ideathon_admin_token', response.token);
    } catch (err) {
      this.clearToken();
      throw err;
    }
  }

  async changePassword(currentPassword, newPassword) {
    return this.request('/admin/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  async getStats() {
    return this.request('/admin/stats');
  }

  async getAllTeams() {
    return this.request('/admin/teams');
  }

  async getActivity(limit = 100, offset = 0) {
    return this.request(`/admin/activity?limit=${limit}&offset=${offset}`);
  }

  // Assignments API
  async drawLottery() {
    return this.request('/assignments/draw', { method: 'POST' });
  }

  async getAssignments() {
    return this.request('/assignments', { auth: false });
  }

  async getDrawStatus() {
    return this.request('/assignments/draw/status', { auth: false });
  }

  async confirmAssignment(assignmentId) {
    return this.request(`/assignments/${assignmentId}/confirm`, { method: 'POST' });
  }

  async clearAssignments() {
    return this.request('/assignments/clear', { method: 'DELETE' });
  }

  async getTeamAssignment(teamId) {
    return this.request(`/assignments/team/${teamId}`, { auth: false });
  }

  async getDomainTeams(domainId) {
    return this.request(`/assignments/domain/${domainId}`, { auth: false });
  }

  // Domains API
  async getDomains() {
    return this.request('/domains', { auth: false });
  }

  async getDomain(id) {
    return this.request(`/domains/${id}`, { auth: false });
  }

  // Reporting API
  async getAdvancedStats() {
    return this.request('/reporting/stats/advanced');
  }

  async exportExcel() {
    const response = await fetch(`${this.baseURL}/reporting/export/excel`, {
      headers: this.getHeaders(),
    });

    if (!response.ok) throw new Error('Export failed');
    return response.blob();
  }

  async exportCSV() {
    const response = await fetch(`${this.baseURL}/reporting/export/csv/detailed`, {
      headers: this.getHeaders(),
    });

    if (!response.ok) throw new Error('Export failed');
    return response.blob();
  }

  async getActivityReport(startDate, endDate, action) {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    if (action) params.append('action', action);

    return this.request(`/reporting/activity?${params.toString()}`);
  }

  async getDomainsReport() {
    return this.request('/reporting/domains/report');
  }

  // Domains API
  async createDomain(data) {
    return this.request('/domains', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateDomain(id, data) {
    return this.request(`/domains/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteDomain(id) {
    return this.request(`/domains/${id}`, { method: 'DELETE' });
  }

  // Health check
  async healthCheck() {
    return this.request('/health', { auth: false });
  }
}

export default IdeathonApiClient;
