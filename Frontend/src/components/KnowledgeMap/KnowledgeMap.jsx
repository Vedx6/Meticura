import React, { useEffect, useMemo, useState } from 'react';
import { Brain, FileCode, Loader2 } from 'lucide-react';
import api from '../../services/api';

const KnowledgeMap = () => {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterDev, setFilterDev] = useState('');

  useEffect(() => {
    const fetchKnowledge = async () => {
      setLoading(true);
      try {
        const response = await api.get('/api/v1/knowledge/', {
          params: filterDev ? { developer: filterDev } : {},
        });
        setEntries(response.data || []);
      } catch {
        setEntries([]);
      } finally {
        setLoading(false);
      }
    };

    fetchKnowledge();
  }, [filterDev]);

  const grouped = useMemo(() => {
    return entries.reduce((acc, entry) => {
      const developer = entry.developer || 'Unknown';
      if (!acc[developer]) {
        acc[developer] = [];
      }
      acc[developer].push(entry);
      return acc;
    }, {});
  }, [entries]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
          <Brain className="w-7 h-7 text-indigo-500" />
          Knowledge Map
        </h2>
        <input
          type="text"
          placeholder="Filter by developer..."
          value={filterDev}
          onChange={(event) => setFilterDev(event.target.value)}
          className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 w-full sm:w-72"
        />
      </div>

      {Object.keys(grouped).length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-sm text-slate-500 text-center">
          No expertise entries available.
        </div>
      )}

      {Object.entries(grouped).map(([developer, files]) => {
        const tech = [...new Set(files.flatMap((item) => item.tech_stack || []))].join(', ');

        return (
          <div key={developer} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-sm font-black">
                {developer[0]}
              </div>
              <div>
                <h3 className="font-bold text-slate-800">{developer}</h3>
                <p className="text-xs text-slate-400">{files.length} files{tech ? ` - ${tech}` : ''}</p>
              </div>
            </div>

            <table className="w-full text-left">
              <thead>
                <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-100">
                  <th className="px-6 py-3">File</th>
                  <th className="px-6 py-3">Commits</th>
                  <th className="px-6 py-3">Expertise</th>
                  <th className="px-6 py-3">Tech</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {files.slice(0, 10).map((file, index) => (
                  <tr key={`${developer}-${index}`} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2 text-sm text-slate-700">
                        <FileCode className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        <span className="truncate max-w-[250px]">{file.file_path}</span>
                      </div>
                    </td>
                    <td className="px-6 py-3 text-sm text-slate-600">{file.commit_count}</td>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-20 bg-slate-100 rounded-full h-2">
                          <div
                            className="bg-indigo-500 rounded-full h-2"
                            style={{ width: `${Math.min((file.expertise_score || 0) * 100, 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-500">
                          {((file.expertise_score || 0) * 100).toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex gap-1 flex-wrap">
                        {(file.tech_stack || []).map((stackName, stackIndex) => (
                          <span
                            key={`${developer}-${index}-${stackIndex}`}
                            className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-bold rounded"
                          >
                            {stackName}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
};

export default KnowledgeMap;
