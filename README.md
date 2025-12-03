# Minimal WebDAV MCP Server

A lightweight WebDAV server with Model Context Protocol (MCP) integration, designed to be easily deployed via Docker.

## Features

-   **WebDAV Server**: Fully functional WebDAV interface for file management.
-   **MCP Interface**: Model Context Protocol support via SSE (Server-Sent Events) for AI agent integration.
-   **Dockerized**: Easy deployment using Docker Compose.
-   **Secure MCP Access**: API Key authentication for MCP endpoints.
-   **Anonymous WebDAV**: Open WebDAV access (configurable in code).

## Prerequisites

-   [Docker](https://www.docker.com/get-started)
-   [Docker Compose](https://docs.docker.com/compose/install/)

## Installation & Setup

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/danvarelajar/minimalWebDav.git
    cd minimalWebDav
    ```

2.  **Configure Environment Variables:**
    Create a `.env` file in the root directory and add your MCP API Key:
    ```bash
    echo "MCP_API_KEY=your_secure_api_key_here" > .env
    ```

3.  **Run with Docker Compose:**
    ```bash
    docker-compose up --build -d
    ```

## Usage

### WebDAV
-   **URL**: `http://localhost:18080/webdav`
-   **Authentication**: None (Anonymous access)
-   **Clients**: Compatible with Finder (macOS), File Explorer (Windows), Cyberduck, etc.

### MCP (Model Context Protocol)
-   **SSE Endpoint**: `http://localhost:18080/sse`
-   **Messages Endpoint**: `http://localhost:18080/messages`
-   **Authentication**: Requires header `x-api-key: <your_mcp_api_key>`

## Development

To run locally without Docker:

1.  Install dependencies:
    ```bash
    npm install
    ```
2.  Start the server:
    ```bash
    npm run dev
    ```
