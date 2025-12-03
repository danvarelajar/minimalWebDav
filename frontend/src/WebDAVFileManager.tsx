import React, { useState, useEffect, useCallback } from 'react';
import { createClient, type FileStat } from 'webdav';
import { Folder, File, Upload, Trash2, FolderPlus, ArrowLeft, RefreshCw } from 'lucide-react';

// Initialize WebDAV client
// In production (docker), this will be relative to the current origin if served from same domain
// For dev, we might need to proxy or point to localhost:18080
const WEBDAV_URL = import.meta.env.DEV ? 'http://localhost:18080/webdav' : '/webdav';

const client = createClient(WEBDAV_URL);

interface FileItem extends FileStat {
    // Add any extra properties if needed
}

export const WebDAVFileManager: React.FC = () => {
    const [currentPath, setCurrentPath] = useState('/');
    const [files, setFiles] = useState<FileItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [dragActive, setDragActive] = useState(false);
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
    const [previewContent, setPreviewContent] = useState<string | null>(null);

    const fetchFiles = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await client.getDirectoryContents(currentPath) as FileItem[];
            setFiles(result);
        } catch (err: any) {
            console.error('Error fetching files:', err);
            setError('Failed to load files. Ensure WebDAV server is running.');
        } finally {
            setLoading(false);
        }
    }, [currentPath]);

    useEffect(() => {
        fetchFiles();
    }, [fetchFiles]);

    useEffect(() => {
        if (previewFile) {
            const extension = previewFile.basename.split('.').pop()?.toLowerCase();
            const isText = ['txt', 'md', 'json', 'log', 'js', 'ts', 'tsx', 'css', 'html', 'xml', 'yml', 'yaml'].includes(extension || '');

            if (isText) {
                fetch(`${WEBDAV_URL}${previewFile.filename}`)
                    .then(res => res.text())
                    .then(text => setPreviewContent(text))
                    .catch(err => setPreviewContent(`Error loading content: ${err.message}`));
            } else {
                setPreviewContent(null);
            }
        } else {
            setPreviewContent(null);
        }
    }, [previewFile]);

    const handleNavigate = (path: string) => {
        setCurrentPath(path);
    };

    const handleGoBack = () => {
        if (currentPath === '/') return;
        const parentPath = currentPath.substring(0, currentPath.lastIndexOf('/')) || '/';
        setCurrentPath(parentPath);
    };

    const handleCreateFolder = async () => {
        const folderName = prompt('Enter folder name:');
        if (!folderName) return;
        try {
            await client.createDirectory(`${currentPath === '/' ? '' : currentPath}/${folderName}`);
            fetchFiles();
        } catch (err) {
            alert('Failed to create folder');
        }
    };

    const handleDelete = async (filename: string) => {
        if (!confirm(`Are you sure you want to delete ${filename}?`)) return;
        try {
            await client.deleteFile(`${currentPath === '/' ? '' : currentPath}/${filename}`);
            fetchFiles();
        } catch (err) {
            alert('Failed to delete item');
        }
    };

    const handleFileUpload = async (file: File) => {
        try {
            const reader = new FileReader();
            reader.onload = async () => {
                const content = reader.result;
                if (content) {
                    await client.putFileContents(`${currentPath === '/' ? '' : currentPath}/${file.name}`, content);
                    fetchFiles();
                }
            };
            reader.readAsArrayBuffer(file);
        } catch (err) {
            alert('Failed to upload file');
        }
    };

    const onDrag = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true);
        } else if (e.type === 'dragleave') {
            setDragActive(false);
        }
    };

    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFileUpload(e.dataTransfer.files[0]);
        }
    };

    const handleFileClick = (file: FileItem) => {
        if (file.type === 'directory') {
            handleNavigate(file.filename);
        } else {
            setPreviewFile(file);
        }
    };

    if (previewFile) {
        return (
            <div className="file-manager-container">
                <div className="preview-container">
                    <header className="preview-header">
                        <button onClick={() => setPreviewFile(null)} className="icon-btn" title="Back to Files">
                            <ArrowLeft size={20} />
                            <span style={{ marginLeft: '8px' }}>Back</span>
                        </button>
                        <div className="preview-title">{previewFile.basename}</div>
                    </header>
                    <div className="preview-content">
                        {previewContent !== null ? (
                            <pre className="preview-text">
                                <code>{previewContent}</code>
                            </pre>
                        ) : (
                            <iframe
                                src={`${WEBDAV_URL}${previewFile.filename}`}
                                className="preview-iframe"
                                title={previewFile.basename}
                            />
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="file-manager-container" onDragEnter={onDrag} onDragLeave={onDrag} onDragOver={onDrag} onDrop={onDrop}>
            {dragActive && <div className="drag-overlay">Drop files to upload</div>}

            <header className="fm-header">
                <div className="fm-controls">
                    <button onClick={handleGoBack} disabled={currentPath === '/'} className="icon-btn">
                        <ArrowLeft size={20} />
                    </button>
                    <div className="path-display">{currentPath}</div>
                </div>
                <div className="fm-actions">
                    <button onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')} className="icon-btn" title="Toggle View">
                        {viewMode === 'grid' ? 'List' : 'Grid'}
                    </button>
                    <button onClick={fetchFiles} className="icon-btn" title="Refresh">
                        <RefreshCw size={20} />
                    </button>
                    <button onClick={handleCreateFolder} className="icon-btn" title="New Folder">
                        <FolderPlus size={20} />
                    </button>
                    <label className="icon-btn" title="Upload File">
                        <Upload size={20} />
                        <input type="file" hidden onChange={(e) => e.target.files && handleFileUpload(e.target.files[0])} />
                    </label>
                </div>
            </header>

            {error && <div className="error-message">{error}</div>}

            <div className={viewMode === 'grid' ? "file-grid" : "file-list"}>
                {loading ? (
                    <div className="loading">Loading...</div>
                ) : files.length === 0 ? (
                    <div className="empty-state">Folder is empty</div>
                ) : (
                    files.map((file) => (
                        <div key={file.filename} className={viewMode === 'grid' ? "file-item" : "file-list-item"} onClick={() => handleFileClick(file)}>
                            <div className="file-icon">
                                {file.type === 'directory' ? <Folder size={viewMode === 'grid' ? 32 : 20} className="folder-icon" /> : <File size={viewMode === 'grid' ? 32 : 20} className="file-icon-svg" />}
                            </div>
                            <div className="file-name">{file.basename}</div>
                            <div className="file-meta">{file.lastmod}</div>
                            <button
                                className="delete-btn"
                                onClick={(e) => { e.stopPropagation(); handleDelete(file.basename); }}
                                title="Delete"
                            >
                                <Trash2 size={16} />
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
};


