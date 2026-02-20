// ============================================================================
// CWAAP Unified Config Mapper - Radware Cloud WAF API Client (Node.js)
// Uses API-KEY + Context authentication (no Okta)
// ============================================================================

const axios = require('axios');
const https = require('https');

const BASE_URL = 'https://api.radwarecloud.app';

class CloudWAFAPI {
  constructor(apiKey, context) {
    this.apiKey = apiKey;
    this.context = context;
  }

  /**
   * Get common headers for all API requests
   */
  getHeaders() {
    return {
      'X-API-KEY': this.apiKey,
      'Context': this.context,
      'Content-Type': 'application/json'
    };
  }

  /**
   * Validate the API key and context by making a test request
   */
  async validate() {
    const response = await axios.get(
      `${BASE_URL}/v1/gms/applications?size=1&page=0`,
      { headers: this.getHeaders() }
    );

    if (response.status !== 200) {
      throw new Error('Authentication failed. Check your API Key and Context.');
    }

    return { context: this.context, validated: true };
  }

  /**
   * Get application list (first page)
   */
  async getAppList() {
    const response = await axios.get(
      `${BASE_URL}/v1/gms/applications?size=200`,
      { headers: this.getHeaders() }
    );

    return response.data;
  }

  /**
   * Get applications with pagination
   */
  async getAppListPage(page = 0) {
    const response = await axios.get(
      `${BASE_URL}/v1/gms/applications?size=200&page=${page}`,
      { headers: this.getHeaders() }
    );

    return response.data;
  }

  /**
   * Fetch ALL applications across all pages, optionally filtered by app name
   * @param {string} appNameFilter
   * @param {function} onProgress - optional callback(message) for progress reporting
   */
  async fetchAllApplications(appNameFilter = 'ALL', onProgress = null) {
    const report = (msg) => { if (onProgress) onProgress(msg); };

    // Fetch first page to determine total pages
    report('Fetching application list (page 1)...');
    const firstPage = await this.getAppListPage(0);

    const totalPages = firstPage.totalPages || 1;
    const totalElements = firstPage.totalElements || 0;
    let allApps = [...(firstPage.content || [])];
    report(`Page 1/${totalPages} fetched (${allApps.length}/${totalElements} applications so far)`);

    // Fetch remaining pages
    for (let page = 1; page < totalPages; page++) {
      report(`Fetching page ${page + 1} of ${totalPages}...`);
      const pageData = await this.getAppListPage(page);
      allApps = allApps.concat(pageData.content || []);
      report(`Page ${page + 1}/${totalPages} fetched (${allApps.length}/${totalElements} applications so far)`);
    }

    // Filter by app name if specified
    if (appNameFilter !== 'ALL') {
      const trimmedFilter = appNameFilter.trim();
      if (trimmedFilter !== '' && trimmedFilter !== 'ALL') {
        allApps = allApps.filter(app => app.name === trimmedFilter);
      }
    }

    return {
      totalElements: allApps.length,
      totalPages: totalPages,
      content: allApps
    };
  }
}

module.exports = CloudWAFAPI;
