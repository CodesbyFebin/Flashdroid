import React, { useState } from 'react';
import { FolderOpen, RefreshCw, Trash2, Download, Upload, File, Folder } from 'lucide-react';
import { useApp } from '../lib/app';
import { Card, Empty, Head, Pill } from '../components/ui';
import { fmtSize } from '../lib/api';

type Entry = { name: string; type: 'dir' | 'file'; size: number };

/* File Manager — real adb: ls -la, pull, push, rm -rf. Paths are validated on the
   server (absolute, no .. , no shell metacharacters) before they reach the device. */
export const FileManager: React.FC = () => {
  const { device, runOperation, busy, push } = useApp();
  const [dir, setDir] = useState('/sdcard');
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [listed, setListed] = useState('');

  const serial = device?.serial;
  const adbReady = !!device && device.transport !== 'fastboot' && device.transport !== 'download';

  const join = (base: string, name: string) => (base.endsWith('/') ? base + name : base + '/' + name);

  const list = async (path = dir) => {
    if (!adbReady) {
      push('WARN', 'Connect a device with USB debugging authorised first.');
      return;
    }
    const job = await runOperation('adb.ls', { serial, path }, { title: `List ${path}` });
    const out = (job?.result as { entries?: Entry[]; path?: string } | undefined) || {};
    if (out.entries) {
      setEntries(out.entries);
      setListed(out.path || path);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <Head
          icon={<FolderOpen size={13} />}
          right={<Pill tone={entries ? 'green' : 'dim'}>{entries ? `${entries.length} ENTRIES` : 'NOT LISTED'}</Pill>}
        >
          File Manager
        </Head>
        <p className="mb-2 text-[11px] text-muted">
          Browse the device with <code>ls -la</code>, pull a file to this machine with <code>adb pull</code>, or delete
          it with <code>rm -rf</code> (a gated operation — the typed word is required).
        </p>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <input
            className="inp !w-[260px] !py-1 font-term text-[10px]"
            data-testid="files-path"
            value={dir}
            onChange={(e) => setDir(e.target.value)}
            placeholder="/sdcard"
          />
          <button className="btn btn-sm" data-testid="files-list" onClick={() => list()} disabled={busy || !adbReady}>
            <RefreshCw size={11} /> List
          </button>
          {listed && listed !== '/' && (
            <button
              className="btn btn-sm"
              onClick={() => {
                const parent = listed.replace(/\/[^/]+\/?$/, '') || '/';
                setDir(parent);
                void list(parent);
              }}
            >
              Up
            </button>
          )}
        </div>
        {!adbReady && <p className="text-[10px] text-amber">No ADB device connected.</p>}
        {entries && entries.length === 0 && <Empty>Empty directory.</Empty>}
        {entries && entries.length > 0 && (
          <div className="term-scroll max-h-[420px] overflow-auto" data-testid="files-table">
            {entries.map((e) => (
              <div
                key={e.name}
                data-testid="file-row"
                className="flex flex-wrap items-center gap-2 border-b border-[rgba(45,255,143,.06)] py-1.5"
              >
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  {e.type === 'dir' ? (
                    <Folder size={11} className="text-neon" />
                  ) : (
                    <File size={11} className="text-faint" />
                  )}
                  <span className="truncate text-[11.5px] text-[#e8fff1]">{e.name}</span>
                  {e.type === 'file' && <span className="font-term text-[9px] text-faint">{fmtSize(e.size)}</span>}
                </span>
                {e.type === 'dir' ? (
                  <button
                    className="btn btn-sm"
                    data-testid="file-open"
                    onClick={() => {
                      const next = join(listed || dir, e.name);
                      setDir(next);
                      void list(next);
                    }}
                  >
                    Open
                  </button>
                ) : (
                  <>
                    <button
                      className="btn btn-sm"
                      data-testid="file-pull"
                      disabled={busy}
                      onClick={() =>
                        runOperation(
                          'adb.pull',
                          { serial, remote: join(listed || dir, e.name) },
                          { title: `Pull ${e.name}` },
                        )
                      }
                    >
                      <Download size={10} /> Pull
                    </button>
                    <button
                      className="btn btn-sm"
                      data-testid="file-delete"
                      disabled={busy}
                      onClick={() =>
                        runOperation(
                          'adb.rm',
                          { serial, path: join(listed || dir, e.name) },
                          { title: `Delete ${e.name}` },
                        )
                      }
                    >
                      <Trash2 size={10} /> Delete
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <Head icon={<Upload size={13} />}>Push a file</Head>
        <p className="mb-2 text-[11px] text-muted">
          Upload a file to the directory above with <code>adb push</code>.
        </p>
        <input
          type="file"
          data-testid="files-push-input"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            await runOperation(
              'adb.push',
              { serial, remote: join(dir, file.name) },
              { file, title: `Push ${file.name}` },
            );
          }}
        />
      </Card>
    </div>
  );
};
