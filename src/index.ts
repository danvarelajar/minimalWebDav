import express from 'express';
import { v2 as webdav } from 'webdav-server';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { z } from 'zod';
import fs from 'fs/promises';
import path from 'path';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 18080;
const DATA_DIR = '/data';

// Request logging middleware
// app.use(express.json()); // REMOVED: Causes WebDAV stream error
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
});

// --- WebDAV Setup ---
const userManager = new webdav.SimpleUserManager();
// No user required for anonymous access, but webdav-server v2 needs a user for privilege manager usually.
// However, for true no-auth, we can try to configure it to accept anonymous or just use a default user without checking password if possible.
// Actually, webdav-server v2 makes it hard to have *no* auth if you want to use the privilege manager effectively without a user context.
// A common pattern for "no auth" in this lib is to use a default user and bypass the HTTPBasicAuthentication or make it always succeed.
// Let's simplify: We'll keep a dummy user but remove the HTTPBasicAuthentication requirement from the server config?
// Or better: Use a custom authenticator that always returns the admin user.

// Internal dummy user for privilege manager (authentication is disabled)
const user = userManager.addUser('mcp', 'dummy', true);
const privilegeManager = new webdav.SimplePathPrivilegeManager();
privilegeManager.setRights(user, '/', ['all']);

// Custom "No Auth" Authenticator
class NoAuth implements webdav.HTTPAuthentication {
    askForAuthentication(ctx: webdav.HTTPRequestContext) {
        return {
            'WWW-Authenticate': 'Basic realm="WebDAV"'
        };
    }

    getUser(ctx: webdav.HTTPRequestContext, callback: (error: Error, user?: webdav.IUser) => void) {
        callback(null as any, user);
    }
}

const webdavServer = new webdav.WebDAVServer({
    httpAuthentication: new NoAuth(),
    privilegeManager: privilegeManager,
    rootFileSystem: new webdav.PhysicalFileSystem(DATA_DIR),
});

// --- MCP Setup ---
const mcpServer = new McpServer({
    name: 'WebDAV MCP Server',
    version: '1.0.0',
});

// Helper to ensure path is within DATA_DIR
const resolvePath = (relativePath: string) => {
    const resolved = path.resolve(DATA_DIR, relativePath.replace(/^\//, ''));
    if (!resolved.startsWith(DATA_DIR)) {
        throw new Error('Access denied: Path outside data directory');
    }
    return resolved;
};

// Tool: list_files
mcpServer.tool(
    'list_files',
    { path: z.string().optional().default('/') },
    async ({ path: relativePath }) => {
        console.log(`[MCP] Tool called: list_files, path=${relativePath}`);
        try {
            const fullPath = resolvePath(relativePath);
            const files = await fs.readdir(fullPath, { withFileTypes: true });
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(
                            files.map((f) => ({
                                name: f.name,
                                isDirectory: f.isDirectory(),
                            })),
                            null,
                            2
                        ),
                    },
                ],
            };
        } catch (error: any) {
            return {
                content: [{ type: 'text', text: `Error listing files: ${error.message}` }],
                isError: true,
            };
        }
    }
);

// Tool: read_file
mcpServer.tool(
    'read_file',
    { path: z.string() },
    async ({ path: relativePath }) => {
        console.log(`[MCP] Tool called: read_file, path=${relativePath}`);
        try {
            const fullPath = resolvePath(relativePath);
            const content = await fs.readFile(fullPath, 'utf-8');
            return {
                content: [{ type: 'text', text: content }],
            };
        } catch (error: any) {
            return {
                content: [{ type: 'text', text: `Error reading file: ${error.message}` }],
                isError: true,
            };
        }
    }
);

// Tool: write_file
mcpServer.tool(
    'write_file',
    { path: z.string(), content: z.string() },
    async ({ path: relativePath, content }) => {
        console.log(`[MCP] Tool called: write_file, path=${relativePath}, content_length=${content.length}`);
        try {
            const fullPath = resolvePath(relativePath);
            await fs.mkdir(path.dirname(fullPath), { recursive: true });
            await fs.writeFile(fullPath, content, 'utf-8');
            return {
                content: [{ type: 'text', text: `Successfully wrote to ${relativePath}` }],
            };
        } catch (error: any) {
            return {
                content: [{ type: 'text', text: `Error writing file: ${error.message}` }],
                isError: true,
            };
        }
    }
);

// Tool: create_directory
mcpServer.tool(
    'create_directory',
    { path: z.string() },
    async ({ path: relativePath }) => {
        console.log(`[MCP] Tool called: create_directory, path=${relativePath}`);
        try {
            const fullPath = resolvePath(relativePath);
            await fs.mkdir(fullPath, { recursive: true });
            return {
                content: [{ type: 'text', text: `Successfully created directory ${relativePath}` }],
            };
        } catch (error: any) {
            return {
                content: [{ type: 'text', text: `Error creating directory: ${error.message}` }],
                isError: true,
            };
        }
    }
);

// Tool: delete_directory
mcpServer.tool(
    'delete_directory',
    { path: z.string() },
    async ({ path: relativePath }) => {
        console.log(`[MCP] Tool called: delete_directory, path=${relativePath}`);
        try {
            const fullPath = resolvePath(relativePath);
            await fs.rm(fullPath, { recursive: true, force: true });
            return {
                content: [{ type: 'text', text: `Successfully deleted directory ${relativePath}` }],
            };
        } catch (error: any) {
            return {
                content: [{ type: 'text', text: `Error deleting directory: ${error.message}` }],
                isError: true,
            };
        }
    }
);

// Tool: delete_item
mcpServer.tool(
    'delete_item',
    { path: z.string() },
    async ({ path: relativePath }) => {
        console.log(`[MCP] Tool called: delete_item, path=${relativePath}`);
        try {
            const fullPath = resolvePath(relativePath);
            await fs.rm(fullPath, { recursive: true, force: true });
            return {
                content: [{ type: 'text', text: `Successfully deleted ${relativePath}` }],
            };
        } catch (error: any) {
            return {
                content: [{ type: 'text', text: `Error deleting item: ${error.message}` }],
                isError: true,
            };
        }
    }
);

// --- Express & SSE Setup ---
app.use(cors());

// Middleware for MCP API Key authentication
const mcpAuthMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const apiKey = req.headers['x-api-key'];
    const validApiKey = process.env.MCP_API_KEY;

    if (!validApiKey) {
        console.warn('MCP_API_KEY not set in environment. allowing all requests (unsafe)');
        next();
        return;
    }

    if (apiKey !== validApiKey) {
        res.status(401).send('Unauthorized: Invalid API Key');
        return;
    }
    next();
};

const transports = new Map<string, SSEServerTransport>();

app.get('/sse', mcpAuthMiddleware, async (req, res) => {
    console.log(`[MCP] New SSE connection request from ${req.ip}`);
    const transport = new SSEServerTransport('/messages', res);
    console.log(`[MCP] Created new transport with sessionId: ${transport.sessionId}`);
    transports.set(transport.sessionId, transport);

    transport.onclose = () => {
        console.log(`[MCP] Transport closed for sessionId: ${transport.sessionId}`);
        transports.delete(transport.sessionId);
    };

    await mcpServer.connect(transport);
});

app.post('/messages', mcpAuthMiddleware, express.json(), async (req, res) => {
    console.log(`[MCP] Message received`);

    const sessionId = req.query.sessionId as string;
    if (!sessionId) {
        res.status(400).send('Missing sessionId parameter');
        return;
    }

    const transport = transports.get(sessionId);
    if (!transport) {
        res.status(404).send('Session not found');
        return;
    }

    await transport.handlePostMessage(req, res, req.body);
});

// Serve a welcome page for GET /webdav (browser access)
app.get(['/webdav', '/webdav/'], (req, res) => {
    res.send(`
    <html>
      <head><title>WebDAV Server</title></head>
      <body style="font-family: system-ui; max-width: 600px; margin: 40px auto; padding: 20px;">
        <h1>WebDAV Server is Running</h1>
        <p>This endpoint is designed for WebDAV clients (Finder, Explorer, Cyberduck, etc.).</p>
        <p><strong>Connection Details:</strong></p>
        <ul>
          <li>URL: <code>http://localhost:${PORT}/webdav</code></li>
          <li>Authentication: None (Anonymous)</li>
        </ul>
        <p>To access via MCP, use the SSE endpoint at <code>/sse</code>.</p>
      </body>
    </html>
  `);
});

// Mount WebDAV at /webdav
app.use('/webdav', (req, res, next) => {
    if (req.method === 'GET') {
        // Force inline display so browser tries to render it
        res.setHeader('Content-Disposition', 'inline');

        // Fix for text files not displaying
        if (req.url.endsWith('.txt')) {
            res.setHeader('Content-Type', 'text/plain');
        } else if (req.url.endsWith('.md')) {
            res.setHeader('Content-Type', 'text/plain');
        } else if (req.url.endsWith('.json')) {
            res.setHeader('Content-Type', 'application/json');
        } else if (req.url.endsWith('.log')) {
            res.setHeader('Content-Type', 'text/plain');
        }
    }
    next();
});
app.use(webdav.extensions.express('/webdav', webdavServer));

// Serve static files from frontend/dist
const FRONTEND_DIST = path.join(__dirname, '../frontend/dist');
app.use(express.static(FRONTEND_DIST));

// Handle SPA routing: serve index.html for any unknown route
// excluding /webdav, /sse, /messages which are handled above
app.get('*', (req, res) => {
    if (req.path.startsWith('/webdav') || req.path.startsWith('/sse') || req.path.startsWith('/messages')) {
        return res.status(404).send('Not Found');
    }
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`WebDAV available at http://localhost:${PORT}/webdav`);
    console.log(`MCP SSE endpoint at http://localhost:${PORT}/sse`);
});
