export const WINDOWS_ARCHIVER_HOST_NAME = 'com.sinistroflow.wa_archiver';
export const WINDOWS_ARCHIVER_VERSION = '2.0.0';

export interface WindowsArchiverBundleFiles {
  'Instalar_Arquivador_SinistroFlow.bat': string;
  'SinistroFlowArchiver.cs': string;
  'LEIA-ME_INSTALACAO.txt': string;
}

function utf8ToBase64Wrapped(input: string, lineWidth = 76): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    let part = '';
    for (let j = 0; j < slice.length; j++) {
      part += String.fromCharCode(slice[j]);
    }
    binary += part;
  }
  const b64 = btoa(binary);
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += lineWidth) {
    lines.push(b64.slice(i, i + lineWidth));
  }
  return lines.join('\r\n');
}

function buildNativeArchiverCSharpSource(): string {
  // Written in strict C# 5.0 (.NET Framework 4.x csc.exe compatible — built into every Windows 10/11 PC)
  return `// SinistroFlow — Arquivador Automatico WhatsApp (Host Nativo Windows .NET 4.x)
// Versao: ${WINDOWS_ARCHIVER_VERSION}
// Zero Python, zero dependencias externas, 100% local via Chrome Native Messaging (stdio binario).

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace SinistroFlowArchiver
{
    public class ClientRecord
    {
        public string phoneKey { get; set; }
        public string displayName { get; set; }
        public string folderSlug { get; set; }
        public string firstSeenAt { get; set; }
        public string lastSeenAt { get; set; }

        public ClientRecord()
        {
            phoneKey = "";
            displayName = "";
            folderSlug = "";
            firstSeenAt = "";
            lastSeenAt = "";
        }
    }

    public class ArchivedFileRecord
    {
        public int id { get; set; }
        public string msgId { get; set; }
        public string phoneKey { get; set; }
        public string clientName { get; set; }
        public string receivedAt { get; set; }
        public string receivedYear { get; set; }
        public string receivedDate { get; set; }
        public string category { get; set; }
        public string originalFilename { get; set; }
        public string savedFilename { get; set; }
        public string savedPath { get; set; }
        public string mimeType { get; set; }
        public long fileSize { get; set; }
        public string sha256 { get; set; }
        public string status { get; set; }
        public string errorMessage { get; set; }
        public int attempts { get; set; }
        public string createdAt { get; set; }
        public string updatedAt { get; set; }

        public ArchivedFileRecord()
        {
            msgId = "";
            phoneKey = "";
            clientName = "";
            receivedAt = "";
            receivedYear = "";
            receivedDate = "";
            category = "Documentos";
            originalFilename = "";
            savedFilename = "";
            savedPath = "";
            mimeType = "";
            sha256 = "";
            status = "saved";
            errorMessage = "";
            attempts = 1;
            createdAt = "";
            updatedAt = "";
        }
    }

    public class ArchiverDatabase
    {
        public int version { get; set; }
        public int nextFileId { get; set; }
        public string destinationDir { get; set; }
        public Dictionary<string, ClientRecord> clients { get; set; }
        public List<ArchivedFileRecord> files { get; set; }

        public ArchiverDatabase()
        {
            version = 2;
            nextFileId = 1;
            destinationDir = @"D:\\ARQUIVOS_WHATSAPP";
            clients = new Dictionary<string, ClientRecord>(StringComparer.OrdinalIgnoreCase);
            files = new List<ArchivedFileRecord>();
        }
    }

    public class ActiveTransfer
    {
        public string transferId;
        public string msgId;
        public string phoneKey;
        public string clientName;
        public string folderSlug;
        public string receivedAt;
        public string receivedYear;
        public string receivedDate;
        public string category;
        public string originalFilename;
        public string safeFilename;
        public string mimeType;
        public string partPath;
        public FileStream stream;
        public SHA256 sha256;
        public long bytesWritten;
    }

    public static class ArchiverUtil
    {
        public const string HostName = "${WINDOWS_ARCHIVER_HOST_NAME}";
        public const string HostVersion = "${WINDOWS_ARCHIVER_VERSION}";
        public const string RuntimeLabel = "Windows Nativo (.NET)";
        public const string CatDocuments = "Documentos";
        public const string CatImages = "Imagens";
        public const string CatVideos = "V\\u00eddeos";
        public const string CatAudios = "\\u00c1udios";

        private static readonly HashSet<string> WindowsReservedNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "CON", "PRN", "AUX", "NUL",
            "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
            "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"
        };

        public static JavaScriptSerializer CreateSerializer()
        {
            JavaScriptSerializer ser = new JavaScriptSerializer();
            ser.MaxJsonLength = int.MaxValue;
            ser.RecursionLimit = 64;
            return ser;
        }

        public static string GetAppDataDir()
        {
            string envOverride = Environment.GetEnvironmentVariable("SINISTROFLOW_ARCHIVER_DATA_DIR");
            string baseDir;
            if (!string.IsNullOrEmpty(envOverride) && envOverride.Trim().Length > 0)
            {
                baseDir = envOverride.Trim();
            }
            else
            {
                string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                if (string.IsNullOrEmpty(localApp))
                {
                    localApp = Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? ".";
                }
                baseDir = Path.Combine(localApp, "SinistroFlowArchiver");
            }
            Directory.CreateDirectory(baseDir);
            return baseDir;
        }

        public static string GetDbPath()
        {
            return Path.Combine(GetAppDataDir(), "arquivador_db.json");
        }

        public static string GetTmpDir()
        {
            string tmp = Path.Combine(GetAppDataDir(), "tmp_uploads");
            Directory.CreateDirectory(tmp);
            return tmp;
        }

        public static string GetDefaultDestinationDir()
        {
            try
            {
                if (Directory.Exists(@"D:\\"))
                {
                    return @"D:\\ARQUIVOS_WHATSAPP";
                }
            }
            catch { }
            return @"C:\\ARQUIVOS_WHATSAPP";
        }

        public static string NowIso()
        {
            return DateTime.Now.ToString("yyyy-MM-dd'T'HH:mm:ss", CultureInfo.InvariantCulture);
        }

        public static string NormalizePhoneKey(string raw)
        {
            string digits = Regex.Replace(raw ?? "", @"\\D", "");
            if (digits.Length > 11 && digits.StartsWith("55", StringComparison.Ordinal))
            {
                digits = digits.Substring(2);
            }
            return digits;
        }

        public static string ComputeSha1Short(string text)
        {
            using (SHA1 sha = SHA1.Create())
            {
                byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(text ?? ""));
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < hash.Length && sb.Length < 10; i++)
                {
                    sb.Append(hash[i].ToString("x2", CultureInfo.InvariantCulture));
                }
                return sb.ToString();
            }
        }

        public static string SanitizeSegment(string value, string fallback, int maxLen)
        {
            string text = (value ?? "").Trim();
            text = Regex.Replace(text, @"[\\x00-\\x1f\\x7f]", "");
            text = Regex.Replace(text, @"[<>:""/\\\\|?*]+", "_");
            text = Regex.Replace(text, @"\\s+", " ").Trim(' ', '.', '_', '-');
            if (string.IsNullOrEmpty(text) || text == "." || text == "..")
            {
                text = fallback;
            }
            string upperStem = text.Split('.')[0].ToUpperInvariant();
            if (WindowsReservedNames.Contains(upperStem))
            {
                text = "_" + text;
            }
            if (text.Length > maxLen)
            {
                text = text.Substring(0, maxLen).TrimEnd(' ', '.', '_', '-');
                if (string.IsNullOrEmpty(text)) text = fallback;
            }
            return text;
        }

        public static string SanitizeFilename(string rawName, string fallbackStem, string fallbackExt)
        {
            string cleanedRaw = (rawName ?? "").Replace('\\\\', '/');
            int lastSlash = cleanedRaw.LastIndexOf('/');
            string baseName = (lastSlash >= 0 ? cleanedRaw.Substring(lastSlash + 1) : cleanedRaw).Trim();
            baseName = Regex.Replace(baseName, @"[\\x00-\\x1f\\x7f]", "");
            baseName = Regex.Replace(baseName, @"[<>:""/\\\\|?*]+", "_");
            baseName = Regex.Replace(baseName, @"\\s+", " ").Trim(' ', '.');

            string cleanFallbackExt = "";
            if (!string.IsNullOrEmpty(fallbackExt))
            {
                cleanFallbackExt = fallbackExt.StartsWith(".", StringComparison.Ordinal) ? fallbackExt : "." + fallbackExt;
            }

            if (string.IsNullOrEmpty(baseName) || baseName == "." || baseName == "..")
            {
                return SanitizeSegment(fallbackStem, "arquivo", 80) + cleanFallbackExt;
            }

            string stem = Path.GetFileNameWithoutExtension(baseName) ?? "";
            string ext = Path.GetExtension(baseName) ?? "";
            stem = stem.Trim(' ', '.');
            if (string.IsNullOrEmpty(stem)) stem = fallbackStem;
            if (WindowsReservedNames.Contains(stem.ToUpperInvariant()))
            {
                stem = "_" + stem;
            }
            ext = Regex.Replace(ext, @"[^a-zA-Z0-9.]", "");
            if (ext.Length > 16) ext = ext.Substring(0, 16);
            if (string.IsNullOrEmpty(ext) && !string.IsNullOrEmpty(cleanFallbackExt))
            {
                ext = cleanFallbackExt;
            }
            if (stem.Length > 110)
            {
                stem = stem.Substring(0, 110).TrimEnd(' ', '.');
                if (string.IsNullOrEmpty(stem)) stem = fallbackStem;
            }
            return stem + ext;
        }

        public static string InferExtFromMime(string mimeType, string category)
        {
            string m = (mimeType ?? "").ToLowerInvariant().Split(';')[0].Trim();
            switch (m)
            {
                case "application/pdf": return ".pdf";
                case "image/jpeg":
                case "image/jpg": return ".jpg";
                case "image/png": return ".png";
                case "image/webp": return ".webp";
                case "image/gif": return ".gif";
                case "image/heic": return ".heic";
                case "video/mp4": return ".mp4";
                case "video/3gpp": return ".3gp";
                case "video/quicktime": return ".mov";
                case "video/webm": return ".webm";
                case "audio/ogg":
                case "audio/opus": return ".ogg";
                case "audio/mpeg": return ".mp3";
                case "audio/mp4": return ".m4a";
                case "audio/aac": return ".aac";
                case "audio/wav": return ".wav";
                case "application/msword": return ".doc";
                case "application/vnd.openxmlformats-officedocument.wordprocessingml.document": return ".docx";
                case "application/vnd.ms-excel": return ".xls";
                case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": return ".xlsx";
                case "application/zip": return ".zip";
                case "text/plain": return ".txt";
                case "text/csv": return ".csv";
            }
            if (category == CatImages) return ".jpg";
            if (category == CatVideos) return ".mp4";
            if (category == CatAudios) return ".ogg";
            return ".bin";
        }

        public static string NormalizeCategory(string rawCat)
        {
            string val = (rawCat ?? "").Trim().ToLowerInvariant();
            if (val == "documentos" || val == "document" || val == "documento" || val == "pdf" || val == "docs") return CatDocuments;
            if (val == "imagens" || val == "imagem" || val == "image" || val == "foto" || val == "fotos") return CatImages;
            if (val == "videos" || val == "v\\u00eddeos" || val == "video" || val == "v\\u00eddeo") return CatVideos;
            if (val == "audios" || val == "\\u00e1udios" || val == "audio" || val == "\\u00e1udio" || val == "ptt") return CatAudios;
            return CatDocuments;
        }

        public static DateTime ParseTimestamp(object tsInput)
        {
            if (tsInput != null)
            {
                double numVal;
                if (tsInput is int || tsInput is long || tsInput is double || tsInput is decimal)
                {
                    numVal = Convert.ToDouble(tsInput, CultureInfo.InvariantCulture);
                    if (numVal > 0)
                    {
                        if (numVal > 1e12) numVal = numVal / 1000.0;
                        try
                        {
                            DateTime epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
                            return epoch.AddSeconds(numVal).ToLocalTime();
                        }
                        catch { }
                    }
                }
                else
                {
                    string s = tsInput.ToString().Trim();
                    if (s.Length > 0)
                    {
                        if (double.TryParse(s, NumberStyles.Any, CultureInfo.InvariantCulture, out numVal) && numVal > 0)
                        {
                            if (numVal > 1e12) numVal = numVal / 1000.0;
                            try
                            {
                                DateTime epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
                                return epoch.AddSeconds(numVal).ToLocalTime();
                            }
                            catch { }
                        }
                        DateTime parsedDt;
                        if (DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeLocal, out parsedDt))
                        {
                            return parsedDt.ToLocalTime();
                        }
                    }
                }
            }
            return DateTime.Now;
        }

        public static bool IsPathWithin(string childPath, string rootPath)
        {
            try
            {
                string childFull = Path.GetFullPath(childPath).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
                string rootFull = Path.GetFullPath(rootPath).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
                if (string.Equals(childFull, rootFull, StringComparison.OrdinalIgnoreCase)) return true;
                return childFull.StartsWith(rootFull + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase);
            }
            catch
            {
                return false;
            }
        }

        public static string ChooseNonOverwritingPath(string targetDir, string filename)
        {
            string candidate = Path.Combine(targetDir, filename);
            if (!File.Exists(candidate)) return candidate;

            string stem = Path.GetFileNameWithoutExtension(filename);
            string ext = Path.GetExtension(filename);
            for (int counter = 2; counter < 9999; counter++)
            {
                string next = Path.Combine(targetDir, string.Format(CultureInfo.InvariantCulture, "{0} ({1}){2}", stem, counter, ext));
                if (!File.Exists(next)) return next;
            }
            return Path.Combine(targetDir, stem + "_" + Guid.NewGuid().ToString("N").Substring(0, 6) + ext);
        }

        public static string GetString(Dictionary<string, object> dict, string key, string fallback)
        {
            if (dict == null || !dict.ContainsKey(key) || dict[key] == null) return fallback;
            return dict[key].ToString();
        }

        public static int GetInt(Dictionary<string, object> dict, string key, int fallback)
        {
            if (dict == null || !dict.ContainsKey(key) || dict[key] == null) return fallback;
            int val;
            if (int.TryParse(dict[key].ToString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out val)) return val;
            return fallback;
        }

        public static long GetLong(Dictionary<string, object> dict, string key, long fallback)
        {
            if (dict == null || !dict.ContainsKey(key) || dict[key] == null) return fallback;
            long val;
            if (long.TryParse(dict[key].ToString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out val)) return val;
            return fallback;
        }

        public static bool GetBool(Dictionary<string, object> dict, string key, bool fallback)
        {
            if (dict == null || !dict.ContainsKey(key) || dict[key] == null) return fallback;
            if (dict[key] is bool) return (bool)dict[key];
            bool b;
            if (bool.TryParse(dict[key].ToString(), out b)) return b;
            return fallback;
        }

        public static string EscapeCsvCell(string val)
        {
            return "\\"" + (val ?? "").Replace("\\"", "\\"\\"") + "\\"";
        }
    }

    public class ArchiverStore
    {
        private readonly string _dbPath;
        private readonly JavaScriptSerializer _serializer;
        private ArchiverDatabase _db;
        private readonly Dictionary<string, ArchivedFileRecord> _byMsgId;

        public string DbPath { get { return _dbPath; } }

        public ArchiverStore(string dbPath)
        {
            _dbPath = dbPath;
            _serializer = ArchiverUtil.CreateSerializer();
            _byMsgId = new Dictionary<string, ArchivedFileRecord>(StringComparer.Ordinal);
            Load();
        }

        private void Load()
        {
            _db = null;
            string[] candidates = new string[] { _dbPath, _dbPath + ".bak" };
            for (int i = 0; i < candidates.Length; i++)
            {
                string path = candidates[i];
                if (!File.Exists(path)) continue;
                try
                {
                    string json = File.ReadAllText(path, Encoding.UTF8);
                    ArchiverDatabase loaded = _serializer.Deserialize<ArchiverDatabase>(json);
                    if (loaded != null)
                    {
                        _db = loaded;
                        break;
                    }
                }
                catch { }
            }

            if (_db == null)
            {
                _db = new ArchiverDatabase();
                _db.destinationDir = ArchiverUtil.GetDefaultDestinationDir();
            }
            if (_db.clients == null) _db.clients = new Dictionary<string, ClientRecord>(StringComparer.OrdinalIgnoreCase);
            if (_db.files == null) _db.files = new List<ArchivedFileRecord>();
            if (string.IsNullOrEmpty(_db.destinationDir)) _db.destinationDir = ArchiverUtil.GetDefaultDestinationDir();

            _byMsgId.Clear();
            int maxId = 0;
            for (int i = 0; i < _db.files.Count; i++)
            {
                ArchivedFileRecord rec = _db.files[i];
                if (rec == null) continue;
                if (rec.id > maxId) maxId = rec.id;
                if (!string.IsNullOrEmpty(rec.msgId))
                {
                    _byMsgId[rec.msgId] = rec;
                }
            }
            if (_db.nextFileId <= maxId) _db.nextFileId = maxId + 1;
        }

        private void Save()
        {
            string dir = Path.GetDirectoryName(_dbPath);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
            string tmpPath = _dbPath + ".tmp";
            string bakPath = _dbPath + ".bak";
            string json = _serializer.Serialize(_db);
            File.WriteAllText(tmpPath, json, new UTF8Encoding(false));
            try
            {
                if (File.Exists(_dbPath))
                {
                    File.Copy(_dbPath, bakPath, true);
                }
            }
            catch { }
            if (File.Exists(_dbPath))
            {
                File.Delete(_dbPath);
            }
            File.Move(tmpPath, _dbPath);
        }

        public string GetDestinationDir()
        {
            string raw = (_db.destinationDir ?? "").Trim();
            return raw.Length > 0 ? raw : ArchiverUtil.GetDefaultDestinationDir();
        }

        public Dictionary<string, object> SetDestinationDir(string rawPath)
        {
            string clean = (rawPath ?? "").Trim().TrimEnd('\\\\', '/');
            if (clean.Length == 2 && clean[1] == ':') clean = clean + "\\\\";
            if (string.IsNullOrEmpty(clean))
            {
                return new Dictionary<string, object> { { "ok", false }, { "error", "Caminho da pasta destino vazio." } };
            }
            string[] parts = clean.Split(new char[] { '\\\\', '/' }, StringSplitOptions.RemoveEmptyEntries);
            for (int i = 0; i < parts.Length; i++)
            {
                if (parts[i] == "..")
                {
                    return new Dictionary<string, object> { { "ok", false }, { "error", "Caminho invalido (nao use '..')." } };
                }
            }
            if (!Path.IsPathRooted(clean) || (clean.Length >= 2 && clean[1] != ':' && !clean.StartsWith("\\\\\\\\", StringComparison.Ordinal)))
            {
                return new Dictionary<string, object> { { "ok", false }, { "error", "Informe um caminho absoluto (ex: D:\\\\ARQUIVOS_WHATSAPP)." } };
            }

            try
            {
                Directory.CreateDirectory(clean);
                string probe = Path.Combine(clean, ".sf_write_test_" + Guid.NewGuid().ToString("N").Substring(0, 8));
                File.WriteAllText(probe, "ok", Encoding.UTF8);
                File.Delete(probe);
            }
            catch (Exception exc)
            {
                return new Dictionary<string, object> { { "ok", false }, { "error", "Nao foi possivel gravar na pasta informada: " + exc.Message } };
            }

            _db.destinationDir = clean;
            Save();
            return new Dictionary<string, object> { { "ok", true }, { "destinationDir", clean } };
        }

        public ClientRecord EnsureClient(string phoneKeyRaw, string displayNameRaw)
        {
            string nowIso = ArchiverUtil.NowIso();
            string cleanPhone = ArchiverUtil.NormalizePhoneKey(phoneKeyRaw);
            if (string.IsNullOrEmpty(cleanPhone))
            {
                cleanPhone = "sem_telefone_" + ArchiverUtil.ComputeSha1Short(displayNameRaw ?? "contato");
            }
            string cleanName = (displayNameRaw ?? "").Trim();
            if (string.IsNullOrEmpty(cleanName)) cleanName = cleanPhone;

            ClientRecord existing;
            if (_db.clients.TryGetValue(cleanPhone, out existing) && existing != null)
            {
                if (!string.IsNullOrEmpty(cleanName) && !string.Equals(cleanName, cleanPhone, StringComparison.Ordinal))
                {
                    existing.displayName = cleanName;
                }
                existing.lastSeenAt = nowIso;
                Save();
                return existing;
            }

            string safeName = ArchiverUtil.SanitizeSegment(cleanName, "Cliente", 65);
            string folderSlug = ArchiverUtil.SanitizeSegment(safeName + " - " + cleanPhone, cleanPhone, 95);
            ClientRecord created = new ClientRecord();
            created.phoneKey = cleanPhone;
            created.displayName = cleanName;
            created.folderSlug = folderSlug;
            created.firstSeenAt = nowIso;
            created.lastSeenAt = nowIso;
            _db.clients[cleanPhone] = created;
            Save();
            return created;
        }

        public Dictionary<string, object> CheckExists(List<string> msgIds)
        {
            Dictionary<string, object> existing = new Dictionary<string, object>(StringComparer.Ordinal);
            if (msgIds != null)
            {
                for (int i = 0; i < msgIds.Count; i++)
                {
                    string id = (msgIds[i] ?? "").Trim();
                    if (id.Length == 0) continue;
                    ArchivedFileRecord rec;
                    if (_byMsgId.TryGetValue(id, out rec) && (rec.status == "saved" || rec.status == "duplicate"))
                    {
                        existing[id] = new Dictionary<string, object>
                        {
                            { "status", rec.status },
                            { "savedPath", rec.savedPath }
                        };
                    }
                }
            }
            return new Dictionary<string, object> { { "existing", existing } };
        }

        public ArchivedFileRecord FindDuplicateBySha(string phoneKey, string receivedDate, string sha256)
        {
            if (string.IsNullOrEmpty(sha256)) return null;
            for (int i = _db.files.Count - 1; i >= 0; i--)
            {
                ArchivedFileRecord r = _db.files[i];
                if (r.status == "saved" &&
                    string.Equals(r.phoneKey, phoneKey, StringComparison.OrdinalIgnoreCase) &&
                    string.Equals(r.receivedDate, receivedDate, StringComparison.Ordinal) &&
                    string.Equals(r.sha256, sha256, StringComparison.OrdinalIgnoreCase))
                {
                    return r;
                }
            }
            return null;
        }

        public void UpsertFileRecord(ArchivedFileRecord incoming)
        {
            string nowIso = ArchiverUtil.NowIso();
            ArchivedFileRecord existing;
            if (_byMsgId.TryGetValue(incoming.msgId, out existing) && existing != null)
            {
                existing.clientName = incoming.clientName;
                if (!string.IsNullOrEmpty(incoming.savedFilename)) existing.savedFilename = incoming.savedFilename;
                if (!string.IsNullOrEmpty(incoming.savedPath)) existing.savedPath = incoming.savedPath;
                if (!string.IsNullOrEmpty(incoming.mimeType)) existing.mimeType = incoming.mimeType;
                if (incoming.fileSize > 0) existing.fileSize = incoming.fileSize;
                if (!string.IsNullOrEmpty(incoming.sha256)) existing.sha256 = incoming.sha256;
                existing.status = incoming.status;
                existing.errorMessage = (incoming.errorMessage ?? "");
                if (existing.errorMessage.Length > 500) existing.errorMessage = existing.errorMessage.Substring(0, 500);
                existing.attempts = existing.attempts + 1;
                existing.updatedAt = nowIso;
            }
            else
            {
                incoming.id = _db.nextFileId++;
                incoming.attempts = 1;
                incoming.createdAt = nowIso;
                incoming.updatedAt = nowIso;
                if (incoming.errorMessage != null && incoming.errorMessage.Length > 500)
                {
                    incoming.errorMessage = incoming.errorMessage.Substring(0, 500);
                }
                _db.files.Add(incoming);
                _byMsgId[incoming.msgId] = incoming;
            }
            Save();
        }

        public void AppendCsvAudit(ArchivedFileRecord rec)
        {
            try
            {
                string root = GetDestinationDir();
                Directory.CreateDirectory(root);
                string csvPath = Path.Combine(root, "registro_arquivos.csv");
                bool isNew = !File.Exists(csvPath);
                using (StreamWriter sw = new StreamWriter(csvPath, true, new UTF8Encoding(true)))
                {
                    if (isNew)
                    {
                        sw.WriteLine("Data_Recebimento;Telefone;Cliente;Categoria;Arquivo_Original;Arquivo_Salvo;Tamanho_Bytes;Status;Caminho_Completo;Erro");
                    }
                    string line = string.Join(";", new string[]
                    {
                        ArchiverUtil.EscapeCsvCell(rec.receivedAt),
                        ArchiverUtil.EscapeCsvCell(rec.phoneKey),
                        ArchiverUtil.EscapeCsvCell(rec.clientName),
                        ArchiverUtil.EscapeCsvCell(rec.category),
                        ArchiverUtil.EscapeCsvCell(rec.originalFilename),
                        ArchiverUtil.EscapeCsvCell(rec.savedFilename),
                        ArchiverUtil.EscapeCsvCell(rec.fileSize.ToString(CultureInfo.InvariantCulture)),
                        ArchiverUtil.EscapeCsvCell(rec.status),
                        ArchiverUtil.EscapeCsvCell(rec.savedPath),
                        ArchiverUtil.EscapeCsvCell(rec.errorMessage)
                    });
                    sw.WriteLine(line);
                }
            }
            catch { }
        }

        public Dictionary<string, object> QueryStats()
        {
            string today = DateTime.Today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            int totalSaved = 0;
            long totalBytes = 0;
            int savedToday = 0;
            int errorsCount = 0;
            int pendingCount = 0;
            int duplicatesSkipped = 0;
            Dictionary<string, int> byCat = new Dictionary<string, int>
            {
                { ArchiverUtil.CatDocuments, 0 },
                { ArchiverUtil.CatImages, 0 },
                { ArchiverUtil.CatVideos, 0 },
                { ArchiverUtil.CatAudios, 0 }
            };

            for (int i = 0; i < _db.files.Count; i++)
            {
                ArchivedFileRecord f = _db.files[i];
                if (f.status == "saved")
                {
                    totalSaved++;
                    totalBytes += f.fileSize;
                    if (string.Equals(f.receivedDate, today, StringComparison.Ordinal)) savedToday++;
                    if (byCat.ContainsKey(f.category)) byCat[f.category]++;
                    else byCat[f.category] = 1;
                }
                else if (f.status == "error") errorsCount++;
                else if (f.status == "pending") pendingCount++;
                else if (f.status == "duplicate") duplicatesSkipped++;
            }

            return new Dictionary<string, object>
            {
                { "totalSaved", totalSaved },
                { "totalBytes", totalBytes },
                { "savedToday", savedToday },
                { "clientsCount", _db.clients.Count },
                { "errorsCount", errorsCount },
                { "pendingCount", pendingCount },
                { "duplicatesSkipped", duplicatesSkipped },
                { "byCategory", byCat },
                { "destinationDir", GetDestinationDir() },
                { "dbPath", _dbPath },
                { "hostVersion", ArchiverUtil.HostVersion }
            };
        }

        public List<Dictionary<string, object>> QueryClients(string search, int limit)
        {
            string q = (search ?? "").Trim().ToLowerInvariant();
            int cap = Math.Max(1, Math.Min(500, limit > 0 ? limit : 120));

            Dictionary<string, List<ArchivedFileRecord>> grouped = new Dictionary<string, List<ArchivedFileRecord>>(StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i < _db.files.Count; i++)
            {
                ArchivedFileRecord f = _db.files[i];
                List<ArchivedFileRecord> list;
                if (!grouped.TryGetValue(f.phoneKey, out list))
                {
                    list = new List<ArchivedFileRecord>();
                    grouped[f.phoneKey] = list;
                }
                list.Add(f);
            }

            List<Dictionary<string, object>> result = new List<Dictionary<string, object>>();
            foreach (ClientRecord c in _db.clients.Values)
            {
                if (q.Length > 0)
                {
                    string hay = ((c.displayName ?? "") + " " + (c.phoneKey ?? "") + " " + (c.folderSlug ?? "")).ToLowerInvariant();
                    if (!hay.Contains(q)) continue;
                }

                int totalFiles = 0;
                long totalBytes = 0;
                int docs = 0;
                int imgs = 0;
                int vids = 0;
                int auds = 0;
                int errs = 0;
                string lastFileAt = c.lastSeenAt ?? "";

                List<ArchivedFileRecord> cFiles;
                if (grouped.TryGetValue(c.phoneKey, out cFiles))
                {
                    for (int j = 0; j < cFiles.Count; j++)
                    {
                        ArchivedFileRecord f = cFiles[j];
                        if (string.Compare(f.receivedAt ?? "", lastFileAt, StringComparison.Ordinal) > 0)
                        {
                            lastFileAt = f.receivedAt;
                        }
                        if (f.status == "saved")
                        {
                            totalFiles++;
                            totalBytes += f.fileSize;
                            if (f.category == ArchiverUtil.CatDocuments) docs++;
                            else if (f.category == ArchiverUtil.CatImages) imgs++;
                            else if (f.category == ArchiverUtil.CatVideos) vids++;
                            else if (f.category == ArchiverUtil.CatAudios) auds++;
                        }
                        else if (f.status == "error")
                        {
                            errs++;
                        }
                    }
                }

                result.Add(new Dictionary<string, object>
                {
                    { "phoneKey", c.phoneKey },
                    { "displayName", c.displayName },
                    { "folderSlug", c.folderSlug },
                    { "totalFiles", totalFiles },
                    { "totalBytes", totalBytes },
                    { "docsCount", docs },
                    { "imagesCount", imgs },
                    { "videosCount", vids },
                    { "audiosCount", auds },
                    { "errorsCount", errs },
                    { "lastFileAt", lastFileAt }
                });
            }

            result.Sort(delegate(Dictionary<string, object> a, Dictionary<string, object> b)
            {
                return string.Compare(b["lastFileAt"].ToString(), a["lastFileAt"].ToString(), StringComparison.Ordinal);
            });

            if (result.Count > cap) result = result.GetRange(0, cap);
            return result;
        }

        public List<Dictionary<string, object>> QueryHistory(string search, string category, string status, string phoneKey, int limit)
        {
            string q = (search ?? "").Trim().ToLowerInvariant();
            string normCat = (!string.IsNullOrEmpty(category) && category != "all") ? ArchiverUtil.NormalizeCategory(category) : "";
            string cleanStatus = (!string.IsNullOrEmpty(status) && status != "all") ? status.Trim() : "";
            string cleanPhone = !string.IsNullOrEmpty(phoneKey) ? (ArchiverUtil.NormalizePhoneKey(phoneKey)) : "";
            if (string.IsNullOrEmpty(cleanPhone) && !string.IsNullOrEmpty(phoneKey)) cleanPhone = phoneKey.Trim();
            int cap = Math.Max(1, Math.Min(5000, limit > 0 ? limit : 200));

            List<ArchivedFileRecord> filtered = new List<ArchivedFileRecord>();
            for (int i = 0; i < _db.files.Count; i++)
            {
                ArchivedFileRecord f = _db.files[i];
                if (normCat.Length > 0 && !string.Equals(f.category, normCat, StringComparison.Ordinal)) continue;
                if (cleanStatus.Length > 0 && !string.Equals(f.status, cleanStatus, StringComparison.OrdinalIgnoreCase)) continue;
                if (cleanPhone.Length > 0 && !string.Equals(f.phoneKey, cleanPhone, StringComparison.OrdinalIgnoreCase)) continue;
                if (q.Length > 0)
                {
                    string hay = ((f.clientName ?? "") + " " + (f.phoneKey ?? "") + " " + (f.originalFilename ?? "") + " " + (f.savedFilename ?? "")).ToLowerInvariant();
                    if (!hay.Contains(q)) continue;
                }
                filtered.Add(f);
            }

            filtered.Sort(delegate(ArchivedFileRecord a, ArchivedFileRecord b)
            {
                int cmp = string.Compare(b.receivedAt ?? "", a.receivedAt ?? "", StringComparison.Ordinal);
                if (cmp != 0) return cmp;
                return b.id.CompareTo(a.id);
            });

            if (filtered.Count > cap) filtered = filtered.GetRange(0, cap);

            List<Dictionary<string, object>> rows = new List<Dictionary<string, object>>(filtered.Count);
            for (int i = 0; i < filtered.Count; i++)
            {
                ArchivedFileRecord r = filtered[i];
                rows.Add(new Dictionary<string, object>
                {
                    { "id", r.id },
                    { "msgId", r.msgId },
                    { "phoneKey", r.phoneKey },
                    { "clientName", r.clientName },
                    { "receivedAt", r.receivedAt },
                    { "receivedYear", r.receivedYear },
                    { "receivedDate", r.receivedDate },
                    { "category", r.category },
                    { "originalFilename", r.originalFilename },
                    { "savedFilename", r.savedFilename },
                    { "savedPath", r.savedPath },
                    { "mimeType", r.mimeType },
                    { "fileSize", r.fileSize },
                    { "sha256", r.sha256 },
                    { "status", r.status },
                    { "errorMessage", r.errorMessage },
                    { "attempts", r.attempts },
                    { "updatedAt", r.updatedAt }
                });
            }
            return rows;
        }

        public string ExportCsvText()
        {
            List<Dictionary<string, object>> rows = QueryHistory("", "", "", "", 5000);
            StringBuilder sb = new StringBuilder();
            sb.AppendLine("Data_Recebimento;Telefone;Cliente;Categoria;Arquivo_Original;Arquivo_Salvo;Tamanho_Bytes;Status;Caminho_Completo;Erro");
            for (int i = 0; i < rows.Count; i++)
            {
                Dictionary<string, object> r = rows[i];
                sb.AppendLine(string.Join(";", new string[]
                {
                    ArchiverUtil.EscapeCsvCell(r["receivedAt"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["phoneKey"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["clientName"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["category"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["originalFilename"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["savedFilename"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["fileSize"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["status"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["savedPath"].ToString()),
                    ArchiverUtil.EscapeCsvCell(r["errorMessage"].ToString())
                }));
            }
            return sb.ToString();
        }
    }

    public class NativeArchiverHost
    {
        private readonly ArchiverStore _store;
        private readonly Dictionary<string, ActiveTransfer> _transfers;

        public NativeArchiverHost()
        {
            _store = new ArchiverStore(ArchiverUtil.GetDbPath());
            _transfers = new Dictionary<string, ActiveTransfer>(StringComparer.Ordinal);
        }

        private void CleanupTransfer(string transferId)
        {
            if (string.IsNullOrEmpty(transferId)) return;
            ActiveTransfer t;
            if (!_transfers.TryGetValue(transferId, out t)) return;
            _transfers.Remove(transferId);
            try { if (t.stream != null) t.stream.Close(); } catch { }
            try { if (t.sha256 != null) t.sha256.Dispose(); } catch { }
            try { if (!string.IsNullOrEmpty(t.partPath) && File.Exists(t.partPath)) File.Delete(t.partPath); } catch { }
        }

        private static string ShowWindowsFolderPicker(string initialDir)
        {
            string chosen = null;
            Exception pickerErr = null;
            Thread t = new Thread(delegate()
            {
                try
                {
                    Application.EnableVisualStyles();
                    using (Form owner = new Form())
                    {
                        owner.TopMost = true;
                        owner.ShowInTaskbar = false;
                        owner.StartPosition = FormStartPosition.CenterScreen;
                        owner.Opacity = 0;
                        owner.Width = 1;
                        owner.Height = 1;
                        owner.Show();
                        using (FolderBrowserDialog dlg = new FolderBrowserDialog())
                        {
                            dlg.Description = "Escolha a pasta de destino do Arquivador WhatsApp (SinistroFlow)";
                            dlg.ShowNewFolderButton = true;
                            if (!string.IsNullOrEmpty(initialDir) && Directory.Exists(initialDir))
                            {
                                dlg.SelectedPath = initialDir;
                            }
                            if (dlg.ShowDialog(owner) == DialogResult.OK)
                            {
                                chosen = dlg.SelectedPath;
                            }
                        }
                        owner.Close();
                    }
                }
                catch (Exception ex)
                {
                    pickerErr = ex;
                }
            });
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
            t.Join();
            if (pickerErr != null) throw pickerErr;
            return chosen;
        }

        private static void MoveFileSafe(string srcPath, string dstPath)
        {
            try
            {
                File.Move(srcPath, dstPath);
            }
            catch (IOException)
            {
                File.Copy(srcPath, dstPath, false);
                try { File.Delete(srcPath); } catch { }
            }
        }

        public Dictionary<string, object> HandleMessage(Dictionary<string, object> msg)
        {
            string action = ArchiverUtil.GetString(msg, "action", "").ToUpperInvariant();
            object reqId = (msg != null && msg.ContainsKey("reqId")) ? msg["reqId"] : null;

            try
            {
                if (action == "PING")
                {
                    string root = _store.GetDestinationDir();
                    bool writable = false;
                    try
                    {
                        Directory.CreateDirectory(root);
                        string probe = Path.Combine(root, ".sf_ping_" + Guid.NewGuid().ToString("N").Substring(0, 6));
                        File.WriteAllText(probe, "ok", Encoding.UTF8);
                        File.Delete(probe);
                        writable = true;
                    }
                    catch { writable = false; }

                    return new Dictionary<string, object>
                    {
                        { "reqId", reqId },
                        { "ok", true },
                        { "hostName", ArchiverUtil.HostName },
                        { "hostVersion", ArchiverUtil.HostVersion },
                        { "runtimeLabel", ArchiverUtil.RuntimeLabel },
                        { "pythonVersion", ArchiverUtil.RuntimeLabel },
                        { "destinationDir", root },
                        { "destinationWritable", writable },
                        { "dbPath", _store.DbPath },
                        { "stats", _store.QueryStats() }
                    };
                }

                if (action == "SET_DESTINATION_DIR")
                {
                    Dictionary<string, object> res = _store.SetDestinationDir(ArchiverUtil.GetString(msg, "destinationDir", ""));
                    res["reqId"] = reqId;
                    return res;
                }

                if (action == "PICK_FOLDER")
                {
                    string selected = ShowWindowsFolderPicker(_store.GetDestinationDir());
                    if (string.IsNullOrEmpty(selected))
                    {
                        return new Dictionary<string, object>
                        {
                            { "reqId", reqId },
                            { "ok", false },
                            { "cancelled", true },
                            { "error", "Selecao cancelada." }
                        };
                    }
                    Dictionary<string, object> res = _store.SetDestinationDir(selected);
                    res["reqId"] = reqId;
                    return res;
                }

                if (action == "CHECK_EXISTS")
                {
                    List<string> ids = new List<string>();
                    if (msg != null && msg.ContainsKey("msgIds") && msg["msgIds"] is System.Collections.IEnumerable)
                    {
                        foreach (object item in (System.Collections.IEnumerable)msg["msgIds"])
                        {
                            if (item != null) ids.Add(item.ToString());
                        }
                    }
                    Dictionary<string, object> res = _store.CheckExists(ids);
                    res["reqId"] = reqId;
                    res["ok"] = true;
                    return res;
                }

                if (action == "START_FILE")
                {
                    string msgId = ArchiverUtil.GetString(msg, "msgId", "").Trim();
                    if (msgId.Length == 0)
                    {
                        return new Dictionary<string, object> { { "reqId", reqId }, { "ok", false }, { "error", "msgId ausente." } };
                    }

                    Dictionary<string, object> check = _store.CheckExists(new List<string> { msgId });
                    Dictionary<string, object> existingMap = (Dictionary<string, object>)check["existing"];
                    if (existingMap.ContainsKey(msgId))
                    {
                        Dictionary<string, object> ex = (Dictionary<string, object>)existingMap[msgId];
                        return new Dictionary<string, object>
                        {
                            { "reqId", reqId },
                            { "ok", true },
                            { "alreadyArchived", true },
                            { "status", ex["status"] },
                            { "savedPath", ex["savedPath"] }
                        };
                    }

                    string phoneRaw = ArchiverUtil.GetString(msg, "phone", "");
                    string clientNameRaw = ArchiverUtil.GetString(msg, "clientName", "").Trim();
                    ClientRecord client = _store.EnsureClient(phoneRaw, clientNameRaw);
                    string category = ArchiverUtil.NormalizeCategory(ArchiverUtil.GetString(msg, "category", ""));
                    object tsObj = (msg.ContainsKey("timestampSec") && msg["timestampSec"] != null) ? msg["timestampSec"] : (msg.ContainsKey("receivedAt") ? msg["receivedAt"] : null);
                    DateTime dt = ArchiverUtil.ParseTimestamp(tsObj);
                    string yearStr = dt.ToString("yyyy", CultureInfo.InvariantCulture);
                    string dateStr = dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                    string receivedIso = dt.ToString("yyyy-MM-dd'T'HH:mm:ss", CultureInfo.InvariantCulture);
                    string mimeType = ArchiverUtil.GetString(msg, "mimeType", "");
                    string ext = ArchiverUtil.InferExtFromMime(mimeType, category);
                    string rawFilename = ArchiverUtil.GetString(msg, "filename", "").Trim();
                    if (rawFilename.Length == 0)
                    {
                        string prefix = "arquivo";
                        if (category == ArchiverUtil.CatDocuments) prefix = "documento";
                        else if (category == ArchiverUtil.CatImages) prefix = "imagem";
                        else if (category == ArchiverUtil.CatVideos) prefix = "video";
                        else if (category == ArchiverUtil.CatAudios) prefix = "audio";
                        rawFilename = prefix + "_" + dt.ToString("HHmmss", CultureInfo.InvariantCulture) + ext;
                    }
                    string safeFilename = ArchiverUtil.SanitizeFilename(rawFilename, "arquivo", ext);
                    string transferId = "tr_" + Guid.NewGuid().ToString("N");
                    string partPath = Path.Combine(ArchiverUtil.GetTmpDir(), transferId + ".part");

                    ActiveTransfer tr = new ActiveTransfer();
                    tr.transferId = transferId;
                    tr.msgId = msgId;
                    tr.phoneKey = client.phoneKey;
                    tr.clientName = client.displayName;
                    tr.folderSlug = client.folderSlug;
                    tr.receivedAt = receivedIso;
                    tr.receivedYear = yearStr;
                    tr.receivedDate = dateStr;
                    tr.category = category;
                    tr.originalFilename = rawFilename;
                    tr.safeFilename = safeFilename;
                    tr.mimeType = mimeType;
                    tr.partPath = partPath;
                    tr.stream = new FileStream(partPath, FileMode.Create, FileAccess.Write, FileShare.None, 65536);
                    tr.sha256 = SHA256.Create();
                    tr.bytesWritten = 0;

                    _transfers[transferId] = tr;
                    return new Dictionary<string, object> { { "reqId", reqId }, { "ok", true }, { "transferId", transferId } };
                }

                if (action == "FILE_CHUNK")
                {
                    string transferId = ArchiverUtil.GetString(msg, "transferId", "");
                    ActiveTransfer tr;
                    if (!_transfers.TryGetValue(transferId, out tr))
                    {
                        return new Dictionary<string, object> { { "reqId", reqId }, { "ok", false }, { "error", "Transferencia nao encontrada." } };
                    }
                    string chunkB64 = ArchiverUtil.GetString(msg, "dataBase64", "");
                    byte[] rawBytes = Convert.FromBase64String(chunkB64);
                    if (rawBytes.Length > 0)
                    {
                        tr.stream.Write(rawBytes, 0, rawBytes.Length);
                        tr.sha256.TransformBlock(rawBytes, 0, rawBytes.Length, null, 0);
                        tr.bytesWritten += rawBytes.Length;
                    }
                    return new Dictionary<string, object> { { "reqId", reqId }, { "ok", true }, { "bytesWritten", tr.bytesWritten } };
                }

                if (action == "FINISH_FILE")
                {
                    string transferId = ArchiverUtil.GetString(msg, "transferId", "");
                    ActiveTransfer tr;
                    if (!_transfers.TryGetValue(transferId, out tr))
                    {
                        return new Dictionary<string, object> { { "reqId", reqId }, { "ok", false }, { "error", "Transferencia nao encontrada para finalizar." } };
                    }
                    _transfers.Remove(transferId);

                    tr.stream.Flush(true);
                    tr.stream.Close();
                    tr.sha256.TransformFinalBlock(new byte[0], 0, 0);
                    byte[] hashBytes = tr.sha256.Hash;
                    tr.sha256.Dispose();

                    StringBuilder hashSb = new StringBuilder(64);
                    for (int i = 0; i < hashBytes.Length; i++)
                    {
                        hashSb.Append(hashBytes[i].ToString("x2", CultureInfo.InvariantCulture));
                    }
                    string sha256Hex = hashSb.ToString();
                    long fileSize = tr.bytesWritten;

                    ArchivedFileRecord dup = _store.FindDuplicateBySha(tr.phoneKey, tr.receivedDate, sha256Hex);
                    if (dup != null)
                    {
                        try { if (File.Exists(tr.partPath)) File.Delete(tr.partPath); } catch { }
                        ArchivedFileRecord dupRec = new ArchivedFileRecord();
                        dupRec.msgId = tr.msgId;
                        dupRec.phoneKey = tr.phoneKey;
                        dupRec.clientName = tr.clientName;
                        dupRec.receivedAt = tr.receivedAt;
                        dupRec.receivedYear = tr.receivedYear;
                        dupRec.receivedDate = tr.receivedDate;
                        dupRec.category = tr.category;
                        dupRec.originalFilename = tr.originalFilename;
                        dupRec.savedFilename = dup.savedFilename;
                        dupRec.savedPath = dup.savedPath;
                        dupRec.mimeType = tr.mimeType;
                        dupRec.fileSize = fileSize;
                        dupRec.sha256 = sha256Hex;
                        dupRec.status = "duplicate";
                        dupRec.errorMessage = "";
                        _store.UpsertFileRecord(dupRec);

                        return new Dictionary<string, object>
                        {
                            { "reqId", reqId },
                            { "ok", true },
                            { "status", "duplicate" },
                            { "savedPath", dup.savedPath },
                            { "savedFilename", dup.savedFilename },
                            { "sha256", sha256Hex },
                            { "fileSize", fileSize }
                        };
                    }

                    string rootDir = _store.GetDestinationDir();
                    string targetDir = Path.Combine(Path.Combine(Path.Combine(Path.Combine(rootDir, tr.receivedYear), tr.folderSlug), tr.receivedDate), tr.category);
                    if (!ArchiverUtil.IsPathWithin(targetDir, rootDir))
                    {
                        try { if (File.Exists(tr.partPath)) File.Delete(tr.partPath); } catch { }
                        return new Dictionary<string, object> { { "reqId", reqId }, { "ok", false }, { "error", "Caminho fora da pasta raiz autorizada." } };
                    }

                    Directory.CreateDirectory(targetDir);
                    string finalPath = ArchiverUtil.ChooseNonOverwritingPath(targetDir, tr.safeFilename);
                    if (!ArchiverUtil.IsPathWithin(finalPath, rootDir))
                    {
                        try { if (File.Exists(tr.partPath)) File.Delete(tr.partPath); } catch { }
                        return new Dictionary<string, object> { { "reqId", reqId }, { "ok", false }, { "error", "Arquivo fora da pasta raiz autorizada." } };
                    }

                    MoveFileSafe(tr.partPath, finalPath);

                    ArchivedFileRecord savedRec = new ArchivedFileRecord();
                    savedRec.msgId = tr.msgId;
                    savedRec.phoneKey = tr.phoneKey;
                    savedRec.clientName = tr.clientName;
                    savedRec.receivedAt = tr.receivedAt;
                    savedRec.receivedYear = tr.receivedYear;
                    savedRec.receivedDate = tr.receivedDate;
                    savedRec.category = tr.category;
                    savedRec.originalFilename = tr.originalFilename;
                    savedRec.savedFilename = Path.GetFileName(finalPath);
                    savedRec.savedPath = finalPath;
                    savedRec.mimeType = tr.mimeType;
                    savedRec.fileSize = fileSize;
                    savedRec.sha256 = sha256Hex;
                    savedRec.status = "saved";
                    savedRec.errorMessage = "";
                    _store.UpsertFileRecord(savedRec);
                    _store.AppendCsvAudit(savedRec);

                    return new Dictionary<string, object>
                    {
                        { "reqId", reqId },
                        { "ok", true },
                        { "status", "saved" },
                        { "savedPath", finalPath },
                        { "savedFilename", savedRec.savedFilename },
                        { "sha256", sha256Hex },
                        { "fileSize", fileSize },
                        { "stats", _store.QueryStats() }
                    };
                }

                if (action == "ABORT_FILE")
                {
                    CleanupTransfer(ArchiverUtil.GetString(msg, "transferId", ""));
                    return new Dictionary<string, object> { { "reqId", reqId }, { "ok", true } };
                }

                if (action == "LOG_ERROR")
                {
                    string msgId = ArchiverUtil.GetString(msg, "msgId", "").Trim();
                    if (msgId.Length == 0) msgId = "err_" + Guid.NewGuid().ToString("N").Substring(0, 12);
                    ClientRecord client = _store.EnsureClient(ArchiverUtil.GetString(msg, "phone", ""), ArchiverUtil.GetString(msg, "clientName", ""));
                    object tsObj = (msg.ContainsKey("timestampSec") && msg["timestampSec"] != null) ? msg["timestampSec"] : (msg.ContainsKey("receivedAt") ? msg["receivedAt"] : null);
                    DateTime dt = ArchiverUtil.ParseTimestamp(tsObj);

                    ArchivedFileRecord errRec = new ArchivedFileRecord();
                    errRec.msgId = msgId;
                    errRec.phoneKey = client.phoneKey;
                    errRec.clientName = client.displayName;
                    errRec.receivedAt = dt.ToString("yyyy-MM-dd'T'HH:mm:ss", CultureInfo.InvariantCulture);
                    errRec.receivedYear = dt.ToString("yyyy", CultureInfo.InvariantCulture);
                    errRec.receivedDate = dt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                    errRec.category = ArchiverUtil.NormalizeCategory(ArchiverUtil.GetString(msg, "category", ""));
                    errRec.originalFilename = ArchiverUtil.GetString(msg, "filename", "arquivo");
                    errRec.mimeType = ArchiverUtil.GetString(msg, "mimeType", "");
                    errRec.fileSize = ArchiverUtil.GetLong(msg, "fileSize", 0);
                    errRec.status = ArchiverUtil.GetBool(msg, "isPending", false) ? "pending" : "error";
                    errRec.errorMessage = ArchiverUtil.GetString(msg, "errorMessage", "Falha desconhecida ao baixar midia.");
                    _store.UpsertFileRecord(errRec);

                    return new Dictionary<string, object> { { "reqId", reqId }, { "ok", true }, { "stats", _store.QueryStats() } };
                }

                if (action == "QUERY_STATS")
                {
                    return new Dictionary<string, object> { { "reqId", reqId }, { "ok", true }, { "stats", _store.QueryStats() } };
                }

                if (action == "QUERY_CLIENTS")
                {
                    List<Dictionary<string, object>> clients = _store.QueryClients(
                        ArchiverUtil.GetString(msg, "search", ""),
                        ArchiverUtil.GetInt(msg, "limit", 120)
                    );
                    return new Dictionary<string, object> { { "reqId", reqId }, { "ok", true }, { "clients", clients } };
                }

                if (action == "QUERY_HISTORY")
                {
                    List<Dictionary<string, object>> items = _store.QueryHistory(
                        ArchiverUtil.GetString(msg, "search", ""),
                        ArchiverUtil.GetString(msg, "category", ""),
                        ArchiverUtil.GetString(msg, "status", ""),
                        ArchiverUtil.GetString(msg, "phoneKey", ""),
                        ArchiverUtil.GetInt(msg, "limit", 200)
                    );
                    return new Dictionary<string, object> { { "reqId", reqId }, { "ok", true }, { "items", items } };
                }

                if (action == "EXPORT_CSV")
                {
                    string csvText = _store.ExportCsvText();
                    string csvPath = "";
                    try
                    {
                        string root = _store.GetDestinationDir();
                        Directory.CreateDirectory(root);
                        csvPath = Path.Combine(root, "registro_arquivos.csv");
                        File.WriteAllText(csvPath, csvText, new UTF8Encoding(true));
                    }
                    catch { csvPath = ""; }
                    return new Dictionary<string, object>
                    {
                        { "reqId", reqId },
                        { "ok", true },
                        { "csvText", csvText },
                        { "csvPath", csvPath }
                    };
                }

                if (action == "OPEN_FOLDER")
                {
                    string root = _store.GetDestinationDir();
                    string reqPath = ArchiverUtil.GetString(msg, "path", "").Trim();
                    string folderSlug = ArchiverUtil.GetString(msg, "folderSlug", "").Trim();
                    string target = root;

                    if (reqPath.Length > 0)
                    {
                        target = reqPath;
                    }
                    else if (folderSlug.Length > 0 && Directory.Exists(root))
                    {
                        string[] years = Directory.GetDirectories(root);
                        Array.Sort(years, StringComparer.OrdinalIgnoreCase);
                        Array.Reverse(years);
                        for (int i = 0; i < years.Length; i++)
                        {
                            string cand = Path.Combine(years[i], folderSlug);
                            if (Directory.Exists(cand))
                            {
                                target = cand;
                                break;
                            }
                        }
                    }

                    if (!ArchiverUtil.IsPathWithin(target, root))
                    {
                        return new Dictionary<string, object> { { "reqId", reqId }, { "ok", false }, { "error", "Caminho fora da pasta autorizada." } };
                    }
                    if (!File.Exists(target) && !Directory.Exists(target))
                    {
                        string parent = Path.GetDirectoryName(target);
                        if (!string.IsNullOrEmpty(parent) && Directory.Exists(parent) && ArchiverUtil.IsPathWithin(parent, root))
                        {
                            target = parent;
                        }
                        else
                        {
                            target = root;
                            Directory.CreateDirectory(root);
                        }
                    }

                    if (File.Exists(target))
                    {
                        Process.Start("explorer.exe", "/select,\\"" + target + "\\"");
                    }
                    else
                    {
                        Process.Start("explorer.exe", "\\"" + target + "\\"");
                    }
                    return new Dictionary<string, object> { { "reqId", reqId }, { "ok", true }, { "openedPath", target } };
                }

                return new Dictionary<string, object> { { "reqId", reqId }, { "ok", false }, { "error", "Acao desconhecida: " + action } };
            }
            catch (Exception exc)
            {
                return new Dictionary<string, object> { { "reqId", reqId }, { "ok", false }, { "error", exc.Message } };
            }
        }
    }

    public static class Program
    {
        private static int ReadExact(Stream stream, byte[] buffer, int count)
        {
            int offset = 0;
            while (offset < count)
            {
                int read = stream.Read(buffer, offset, count - offset);
                if (read <= 0) return offset;
                offset += read;
            }
            return offset;
        }

        private static Dictionary<string, object> ReadNativeMessage(Stream input, JavaScriptSerializer ser)
        {
            byte[] lenBuf = new byte[4];
            if (ReadExact(input, lenBuf, 4) < 4) return null;
            int msgLen = BitConverter.ToInt32(lenBuf, 0);
            if (msgLen <= 0 || msgLen > 32 * 1024 * 1024) return null;

            byte[] payload = new byte[msgLen];
            if (ReadExact(input, payload, msgLen) < msgLen) return null;
            string json = Encoding.UTF8.GetString(payload);
            return ser.Deserialize<Dictionary<string, object>>(json);
        }

        private static void WriteNativeMessage(Stream output, JavaScriptSerializer ser, Dictionary<string, object> payload)
        {
            string json = ser.Serialize(payload);
            byte[] encoded = Encoding.UTF8.GetBytes(json);
            byte[] lenBuf = BitConverter.GetBytes(encoded.Length);
            output.Write(lenBuf, 0, 4);
            output.Write(encoded, 0, encoded.Length);
            output.Flush();
        }

        private static int RunSelfTest()
        {
            string tmpDir = Path.Combine(Path.GetTempPath(), "sf_archiver_selftest_" + Guid.NewGuid().ToString("N").Substring(0, 8));
            Directory.CreateDirectory(tmpDir);
            try
            {
                Environment.SetEnvironmentVariable("SINISTROFLOW_ARCHIVER_DATA_DIR", Path.Combine(tmpDir, "appdata"));
                string dest = Path.Combine(tmpDir, "ARQUIVOS_WHATSAPP");
                NativeArchiverHost host = new NativeArchiverHost();

                Dictionary<string, object> rSet = host.HandleMessage(new Dictionary<string, object>
                {
                    { "action", "SET_DESTINATION_DIR" },
                    { "destinationDir", dest }
                });
                if (!(bool)rSet["ok"]) throw new Exception("SET_DESTINATION_DIR falhou.");

                Dictionary<string, object> rStart = host.HandleMessage(new Dictionary<string, object>
                {
                    { "action", "START_FILE" },
                    { "msgId", "selftest_pdf_1" },
                    { "phone", "+55 (11) 98888-1111" },
                    { "clientName", "Andre Pandolfo" },
                    { "category", "Documentos" },
                    { "filename", "boletim_ocorrencia.pdf" },
                    { "mimeType", "application/pdf" },
                    { "timestampSec", 1763980800 }
                });
                if (!(bool)rStart["ok"]) throw new Exception("START_FILE falhou.");
                string tid = rStart["transferId"].ToString();
                host.HandleMessage(new Dictionary<string, object> { { "action", "FILE_CHUNK" }, { "transferId", tid }, { "dataBase64", Convert.ToBase64String(Encoding.UTF8.GetBytes("%PDF-1.4 ")) } });
                host.HandleMessage(new Dictionary<string, object> { { "action", "FILE_CHUNK" }, { "transferId", tid }, { "dataBase64", Convert.ToBase64String(Encoding.UTF8.GetBytes("SINISTROFLOW_OK")) } });
                Dictionary<string, object> rFin = host.HandleMessage(new Dictionary<string, object> { { "action", "FINISH_FILE" }, { "transferId", tid } });
                if (!(bool)rFin["ok"] || rFin["status"].ToString() != "saved") throw new Exception("FINISH_FILE falhou.");
                if (!File.Exists(rFin["savedPath"].ToString())) throw new Exception("Arquivo PDF nao gravado em disco.");

                Dictionary<string, object> rCheck = host.HandleMessage(new Dictionary<string, object>
                {
                    { "action", "CHECK_EXISTS" },
                    { "msgIds", new string[] { "selftest_pdf_1" } }
                });
                Dictionary<string, object> existingMap = (Dictionary<string, object>)rCheck["existing"];
                if (!existingMap.ContainsKey("selftest_pdf_1")) throw new Exception("CHECK_EXISTS nao detectou duplicata.");

                // Test separation of similar contact names with different phones
                Dictionary<string, object> rStart2 = host.HandleMessage(new Dictionary<string, object>
                {
                    { "action", "START_FILE" },
                    { "msgId", "selftest_img_2" },
                    { "phone", "(11) 97777-2222" },
                    { "clientName", "Elaine - terceira Andre Pandolfo" },
                    { "category", "Imagens" },
                    { "filename", "avaria.jpg" },
                    { "mimeType", "image/jpeg" },
                    { "timestampSec", 1763980900 }
                });
                string tid2 = rStart2["transferId"].ToString();
                host.HandleMessage(new Dictionary<string, object> { { "action", "FILE_CHUNK" }, { "transferId", tid2 }, { "dataBase64", Convert.ToBase64String(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 }) } });
                Dictionary<string, object> rFin2 = host.HandleMessage(new Dictionary<string, object> { { "action", "FINISH_FILE" }, { "transferId", tid2 } });
                string p2 = rFin2["savedPath"].ToString();
                if (!p2.Contains("11977772222") || p2.Contains("11988881111")) throw new Exception("Clientes misturados!");

                Console.WriteLine("SINISTROFLOW_ARCHIVER_SELFTEST_OK");
                return 0;
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("SELFTEST_ERROR: " + ex.Message);
                return 1;
            }
            finally
            {
                try { Directory.Delete(tmpDir, true); } catch { }
            }
        }

        public static int Main(string[] args)
        {
            if (args != null)
            {
                for (int i = 0; i < args.Length; i++)
                {
                    if (string.Equals(args[i], "--self-test", StringComparison.OrdinalIgnoreCase))
                    {
                        return RunSelfTest();
                    }
                    if (string.Equals(args[i], "--set-dest", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                    {
                        ArchiverStore store = new ArchiverStore(ArchiverUtil.GetDbPath());
                        Dictionary<string, object> res = store.SetDestinationDir(args[i + 1]);
                        Console.WriteLine(ArchiverUtil.CreateSerializer().Serialize(res));
                        return ((bool)res["ok"]) ? 0 : 1;
                    }
                    if (string.Equals(args[i], "--set-dest-env", StringComparison.OrdinalIgnoreCase))
                    {
                        string envDest = Environment.GetEnvironmentVariable("SF_TARGET_DEST") ?? "";
                        ArchiverStore store = new ArchiverStore(ArchiverUtil.GetDbPath());
                        Dictionary<string, object> res = store.SetDestinationDir(envDest);
                        Console.WriteLine(ArchiverUtil.CreateSerializer().Serialize(res));
                        return ((bool)res["ok"]) ? 0 : 1;
                    }
                }
            }

            JavaScriptSerializer serializer = ArchiverUtil.CreateSerializer();
            NativeArchiverHost host = new NativeArchiverHost();
            Stream stdin = Console.OpenStandardInput();
            Stream stdout = Console.OpenStandardOutput();

            while (true)
            {
                try
                {
                    Dictionary<string, object> msg = ReadNativeMessage(stdin, serializer);
                    if (msg == null) break;
                    Dictionary<string, object> resp = host.HandleMessage(msg);
                    WriteNativeMessage(stdout, serializer, resp);
                }
                catch (Exception ex)
                {
                    try
                    {
                        WriteNativeMessage(stdout, serializer, new Dictionary<string, object>
                        {
                            { "ok", false },
                            { "error", ex.Message }
                        });
                    }
                    catch { break; }
                }
            }
            return 0;
        }
    }
}
`;
}

function buildPowerShellGuiInstallerScript(csharpSourceB64: string): string {
  return `# SinistroFlow — Instalador Visual Nativo Windows v${WINDOWS_ARCHIVER_VERSION} (Zero Python)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Web.Extensions
[System.Windows.Forms.Application]::EnableVisualStyles()

$HostName = '${WINDOWS_ARCHIVER_HOST_NAME}'
$AppVersion = '${WINDOWS_ARCHIVER_VERSION}'
$InstallDir = Join-Path $env:LOCALAPPDATA 'SinistroFlowArchiver'
$ExePath = Join-Path $InstallDir 'SinistroFlowArchiver.exe'
$CsPath = Join-Path $InstallDir 'SinistroFlowArchiver.cs'
$ManifestPath = Join-Path $InstallDir ($HostName + '.json')
$LogPath = Join-Path $InstallDir 'install_log.txt'
$DbPath = Join-Path $InstallDir 'arquivador_db.json'

$CSharpSourceB64 = @'
${csharpSourceB64}
'@

function Write-InstallLog([string]$Line) {
  try {
    if (-not (Test-Path -LiteralPath $InstallDir)) {
      New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    }
    $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    Add-Content -LiteralPath $LogPath -Value "[$ts] $Line" -Encoding UTF8
  } catch {}
}

function Find-CscCompiler {
  $candidates = @(
    (Join-Path $env:WINDIR 'Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'),
    (Join-Path $env:WINDIR 'Microsoft.NET\\Framework\\v4.0.30319\\csc.exe')
  )
  foreach ($c in $candidates) {
    if (Test-Path -LiteralPath $c) { return $c }
  }
  return $null
}

function Detect-SinistroFlowExtensionIds {
  $found = New-Object System.Collections.Generic.List[object]
  $seenIds = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

  $browserRoots = @(
    @{ Browser = 'Google Chrome'; Root = (Join-Path $env:LOCALAPPDATA 'Google\\Chrome\\User Data') },
    @{ Browser = 'Microsoft Edge'; Root = (Join-Path $env:LOCALAPPDATA 'Microsoft\\Edge\\User Data') },
    @{ Browser = 'Brave'; Root = (Join-Path $env:LOCALAPPDATA 'BraveSoftware\\Brave-Browser\\User Data') }
  )

  foreach ($br in $browserRoots) {
    if (-not (Test-Path -LiteralPath $br.Root)) { continue }
    $profileDirs = Get-ChildItem -LiteralPath $br.Root -Directory -ErrorAction SilentlyContinue | Where-Object {
      $_.Name -eq 'Default' -or $_.Name -like 'Profile *'
    }
    foreach ($pDir in $profileDirs) {
      foreach ($prefName in @('Secure Preferences', 'Preferences')) {
        $prefFile = Join-Path $pDir.FullName $prefName
        if (-not (Test-Path -LiteralPath $prefFile)) { continue }
        try {
          $raw = [IO.File]::ReadAllText($prefFile, [Text.Encoding]::UTF8)
          if ($raw -notmatch 'SinistroFlow' -and $raw -notmatch 'wa-page-bridge') { continue }
          $json = $raw | ConvertFrom-Json -ErrorAction Stop
          if ($null -eq $json -or $null -eq $json.extensions -or $null -eq $json.extensions.settings) { continue }
          $settingsObj = $json.extensions.settings
          foreach ($prop in $settingsObj.PSObject.Properties) {
            $extId = [string]$prop.Name
            if ($extId -notmatch '^[a-p]{32}$') { continue }
            $entry = $prop.Value
            if ($null -eq $entry) { continue }
            $manifest = $entry.manifest
            $extName = if ($null -ne $manifest -and $null -ne $manifest.name) { [string]$manifest.name } else { '' }
            $extPath = if ($null -ne $entry.path) { [string]$entry.path } else { '' }
            $isMatch = ($extName -match 'SinistroFlow') -or ($extPath -match 'sinistroflow')
            if (-not $isMatch -and $null -ne $manifest -and $null -ne $manifest.content_scripts) {
              $csText = ($manifest.content_scripts | ConvertTo-Json -Compress -Depth 4)
              if ($csText -match 'wa-page-bridge') { $isMatch = $true }
            }
            if ($isMatch -and $seenIds.Add($extId)) {
              $found.Add([PSCustomObject]@{
                Id = $extId
                Browser = $br.Browser
                Profile = $pDir.Name
                Name = if ($extName) { $extName } else { 'SinistroFlow Mini CRM' }
                Version = if ($null -ne $manifest -and $null -ne $manifest.version) { [string]$manifest.version } else { '' }
              }) | Out-Null
            }
          }
        } catch {}
      }
    }
  }

  # Also read previously registered ID from existing manifest if present
  if (Test-Path -LiteralPath $ManifestPath) {
    try {
      $oldJson = [IO.File]::ReadAllText($ManifestPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
      if ($null -ne $oldJson.allowed_origins) {
        foreach ($orig in $oldJson.allowed_origins) {
          if ([string]$orig -match '^chrome-extension://([a-p]{32})/?$') {
            $prevId = $Matches[1]
            if ($seenIds.Add($prevId)) {
              $found.Add([PSCustomObject]@{
                Id = $prevId
                Browser = 'Registro anterior'
                Profile = 'Salvo'
                Name = 'SinistroFlow Mini CRM'
                Version = ''
              }) | Out-Null
            }
          }
        }
      }
    } catch {}
  }

  return $found
}

function Get-InitialDestinationDir {
  if (Test-Path -LiteralPath $DbPath) {
    try {
      $db = [IO.File]::ReadAllText($DbPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
      if ($db.destinationDir -and $db.destinationDir.Trim().Length -gt 0) {
        return $db.destinationDir.Trim()
      }
    } catch {}
  }
  if (Test-Path -LiteralPath 'D:\\') { return 'D:\\ARQUIVOS_WHATSAPP' }
  return 'C:\\ARQUIVOS_WHATSAPP'
}

function Test-NativeMessagingHandshake([string]$TargetExe) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $TargetExe
  $psi.UseShellExecute = $false
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.CreateNoWindow = $true

  $proc = [System.Diagnostics.Process]::Start($psi)
  try {
    $reqJson = '{"action":"PING","reqId":"installer_handshake"}'
    $reqBytes = [Text.Encoding]::UTF8.GetBytes($reqJson)
    $lenBytes = [BitConverter]::GetBytes([int]$reqBytes.Length)

    $inStream = $proc.StandardInput.BaseStream
    $inStream.Write($lenBytes, 0, 4)
    $inStream.Write($reqBytes, 0, $reqBytes.Length)
    $inStream.Flush()
    $inStream.Close()

    $outStream = $proc.StandardOutput.BaseStream
    $respLenBuf = New-Object byte[] 4
    $got = $outStream.Read($respLenBuf, 0, 4)
    if ($got -lt 4) { throw 'Resposta binaria vazia do executavel nativo.' }
    $respLen = [BitConverter]::ToInt32($respLenBuf, 0)
    if ($respLen -le 0 -or $respLen -gt 1048576) { throw "Tamanho de resposta invalido: $respLen" }

    $respBuf = New-Object byte[] $respLen
    $offset = 0
    while ($offset -lt $respLen) {
      $r = $outStream.Read($respBuf, $offset, $respLen - $offset)
      if ($r -le 0) { break }
      $offset += $r
    }
    $respJson = [Text.Encoding]::UTF8.GetString($respBuf, 0, $offset)
    $respObj = $respJson | ConvertFrom-Json
    if (-not $respObj.ok) { throw "PING retornou erro: $($respObj.error)" }
    return $respObj
  } finally {
    if (-not $proc.HasExited) {
      try { $proc.WaitForExit(1500) | Out-Null } catch {}
      if (-not $proc.HasExited) { try { $proc.Kill() } catch {} }
    }
    $proc.Dispose()
  }
}

# === BUILD WINDOWS GRAPHICAL INSTALLER (WINFORMS) ===
$form = New-Object System.Windows.Forms.Form
$form.Text = "SinistroFlow - Instalador do Arquivador WhatsApp (v$AppVersion)"
$form.Size = New-Object System.Drawing.Size(640, 565)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.BackColor = [System.Drawing.Color]::FromArgb(248, 250, 252)
$form.Font = New-Object System.Drawing.Font('Segoe UI', 9)

# Header Banner
$headerPanel = New-Object System.Windows.Forms.Panel
$headerPanel.Location = New-Object System.Drawing.Point(0, 0)
$headerPanel.Size = New-Object System.Drawing.Size(640, 74)
$headerPanel.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$form.Controls.Add($headerPanel)

$lblTitle = New-Object System.Windows.Forms.Label
$lblTitle.Text = "Arquivador Automático WhatsApp — Windows Nativo v$AppVersion"
$lblTitle.ForeColor = [System.Drawing.Color]::White
$lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
$lblTitle.Location = New-Object System.Drawing.Point(18, 13)
$lblTitle.AutoSize = $true
$headerPanel.Controls.Add($lblTitle)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = "100% Local • Sem Python • Executável nativo (.exe) • Registro seguro apenas para seu Google Chrome"
$lblSub.ForeColor = [System.Drawing.Color]::FromArgb(148, 163, 184)
$lblSub.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$lblSub.Location = New-Object System.Drawing.Point(18, 42)
$lblSub.AutoSize = $true
$headerPanel.Controls.Add($lblSub)

# Section 1: Chrome Extension ID
$grpExt = New-Object System.Windows.Forms.GroupBox
$grpExt.Text = " 1. Extensão Google Chrome (Detecção Automática) "
$grpExt.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
$grpExt.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$grpExt.Location = New-Object System.Drawing.Point(18, 88)
$grpExt.Size = New-Object System.Drawing.Size(588, 112)
$grpExt.BackColor = [System.Drawing.Color]::White
$form.Controls.Add($grpExt)

$lblExtStatus = New-Object System.Windows.Forms.Label
$lblExtStatus.Font = New-Object System.Drawing.Font('Segoe UI', 8.5, [System.Drawing.FontStyle]::Regular)
$lblExtStatus.Location = New-Object System.Drawing.Point(14, 24)
$lblExtStatus.Size = New-Object System.Drawing.Size(560, 20)
$grpExt.Controls.Add($lblExtStatus)

$txtExtId = New-Object System.Windows.Forms.TextBox
$txtExtId.Font = New-Object System.Drawing.Font('Consolas', 10)
$txtExtId.Location = New-Object System.Drawing.Point(14, 48)
$txtExtId.Size = New-Object System.Drawing.Size(435, 26)
$grpExt.Controls.Add($txtExtId)

$btnRedetect = New-Object System.Windows.Forms.Button
$btnRedetect.Text = "Detectar novamente"
$btnRedetect.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$btnRedetect.Location = New-Object System.Drawing.Point(456, 47)
$btnRedetect.Size = New-Object System.Drawing.Size(118, 28)
$btnRedetect.FlatStyle = 'Standard'
$grpExt.Controls.Add($btnRedetect)

$lblExtHelp = New-Object System.Windows.Forms.Label
$lblExtHelp.Text = "Aceita 1 ou mais IDs de 32 letras separados por vírgula (exibido em chrome://extensions)."
$lblExtHelp.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$lblExtHelp.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
$lblExtHelp.Location = New-Object System.Drawing.Point(14, 80)
$lblExtHelp.Size = New-Object System.Drawing.Size(560, 18)
$grpExt.Controls.Add($lblExtHelp)

# Section 2: Destination Folder
$grpDest = New-Object System.Windows.Forms.GroupBox
$grpDest.Text = " 2. Pasta onde os arquivos do WhatsApp serão salvos "
$grpDest.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
$grpDest.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$grpDest.Location = New-Object System.Drawing.Point(18, 212)
$grpDest.Size = New-Object System.Drawing.Size(588, 96)
$grpDest.BackColor = [System.Drawing.Color]::White
$form.Controls.Add($grpDest)

$txtDest = New-Object System.Windows.Forms.TextBox
$txtDest.Font = New-Object System.Drawing.Font('Consolas', 10)
$txtDest.Location = New-Object System.Drawing.Point(14, 28)
$txtDest.Size = New-Object System.Drawing.Size(435, 26)
$txtDest.Text = Get-InitialDestinationDir
$grpDest.Controls.Add($txtDest)

$btnBrowse = New-Object System.Windows.Forms.Button
$btnBrowse.Text = "Procurar..."
$btnBrowse.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$btnBrowse.Location = New-Object System.Drawing.Point(456, 27)
$btnBrowse.Size = New-Object System.Drawing.Size(118, 28)
$grpDest.Controls.Add($btnBrowse)

$lblPreview = New-Object System.Windows.Forms.Label
$lblPreview.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$lblPreview.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
$lblPreview.Location = New-Object System.Drawing.Point(14, 62)
$lblPreview.Size = New-Object System.Drawing.Size(560, 22)
$grpDest.Controls.Add($lblPreview)

function Update-PreviewPath {
  $base = ($txtDest.Text.Trim()).TrimEnd('\\')
  if (-not $base) { $base = 'D:\\ARQUIVOS_WHATSAPP' }
  $yr = (Get-Date).ToString('yyyy')
  $dt = (Get-Date).ToString('yyyy-MM-dd')
  $lblPreview.Text = "Estrutura: $base\\$yr\\Cliente - Telefone\\$dt\\Documentos | Imagens | Vídeos | Áudios"
}
$txtDest.Add_TextChanged({ Update-PreviewPath })
Update-PreviewPath

# Section 3: Progress & Diagnostics Log
$grpLog = New-Object System.Windows.Forms.GroupBox
$grpLog.Text = " 3. Progresso da Instalação e Autoteste "
$grpLog.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
$grpLog.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$grpLog.Location = New-Object System.Drawing.Point(18, 320)
$grpLog.Size = New-Object System.Drawing.Size(588, 146)
$grpLog.BackColor = [System.Drawing.Color]::White
$form.Controls.Add($grpLog)

$progressBar = New-Object System.Windows.Forms.ProgressBar
$progressBar.Location = New-Object System.Drawing.Point(14, 24)
$progressBar.Size = New-Object System.Drawing.Size(560, 14)
$progressBar.Minimum = 0
$progressBar.Maximum = 100
$progressBar.Value = 0
$grpLog.Controls.Add($progressBar)

$txtLog = New-Object System.Windows.Forms.TextBox
$txtLog.Multiline = $true
$txtLog.ReadOnly = $true
$txtLog.ScrollBars = 'Vertical'
$txtLog.Font = New-Object System.Drawing.Font('Consolas', 8.5)
$txtLog.BackColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
$txtLog.ForeColor = [System.Drawing.Color]::FromArgb(226, 232, 240)
$txtLog.Location = New-Object System.Drawing.Point(14, 46)
$txtLog.Size = New-Object System.Drawing.Size(560, 88)
$grpLog.Controls.Add($txtLog)

function Append-GuiLog([string]$Msg) {
  $txtLog.AppendText($Msg + [Environment]::NewLine)
  $txtLog.SelectionStart = $txtLog.TextLength
  $txtLog.ScrollToCaret()
  [System.Windows.Forms.Application]::DoEvents()
  Write-InstallLog $Msg
}

# Bottom Action Buttons
$btnInstall = New-Object System.Windows.Forms.Button
$btnInstall.Text = "Instalar e Testar"
$btnInstall.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
$btnInstall.BackColor = [System.Drawing.Color]::FromArgb(29, 78, 216)
$btnInstall.ForeColor = [System.Drawing.Color]::White
$btnInstall.FlatStyle = 'Flat'
$btnInstall.FlatAppearance.BorderSize = 0
$btnInstall.Location = New-Object System.Drawing.Point(18, 478)
$btnInstall.Size = New-Object System.Drawing.Size(175, 36)
$form.Controls.Add($btnInstall)

$btnOpenFolder = New-Object System.Windows.Forms.Button
$btnOpenFolder.Text = "Abrir Pasta"
$btnOpenFolder.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$btnOpenFolder.Location = New-Object System.Drawing.Point(203, 478)
$btnOpenFolder.Size = New-Object System.Drawing.Size(112, 36)
$form.Controls.Add($btnOpenFolder)

$btnUninstall = New-Object System.Windows.Forms.Button
$btnUninstall.Text = "Desinstalar"
$btnUninstall.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$btnUninstall.ForeColor = [System.Drawing.Color]::FromArgb(185, 28, 28)
$btnUninstall.Location = New-Object System.Drawing.Point(325, 478)
$btnUninstall.Size = New-Object System.Drawing.Size(112, 36)
$form.Controls.Add($btnUninstall)

$btnClose = New-Object System.Windows.Forms.Button
$btnClose.Text = "Fechar"
$btnClose.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$btnClose.Location = New-Object System.Drawing.Point(506, 478)
$btnClose.Size = New-Object System.Drawing.Size(100, 36)
$form.Controls.Add($btnClose)

# Helper to populate detected IDs
function Run-ExtensionDetection {
  $detected = Detect-SinistroFlowExtensionIds
  if ($detected.Count -gt 0) {
    $ids = ($detected | ForEach-Object { $_.Id }) -join ', '
    $first = $detected[0]
    $txtExtId.Text = $ids
    $verLabel = if ($first.Version) { " v$($first.Version)" } else { '' }
    $lblExtStatus.Text = "✓ Detectada automaticamente: $($first.Browser) ($($first.Profile))$verLabel"
    $lblExtStatus.ForeColor = [System.Drawing.Color]::FromArgb(4, 120, 87)
    Append-GuiLog "[OK] Extensao detectada automaticamente: $ids ($($first.Browser) / $($first.Profile))"
  } else {
    $lblExtStatus.Text = "⚠ Extensão não encontrada automaticamente — cole o ID exibido em chrome://extensions"
    $lblExtStatus.ForeColor = [System.Drawing.Color]::FromArgb(180, 83, 9)
    Append-GuiLog "[AVISO] Nenhum ID detectado automaticamente. Cole o ID de 32 letras de chrome://extensions."
  }
}

$btnRedetect.Add_Click({ Run-ExtensionDetection })

$btnBrowse.Add_Click({
  $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
  $dlg.Description = "Escolha a pasta raiz onde os arquivos do WhatsApp serão salvos"
  $dlg.ShowNewFolderButton = $true
  if ($txtDest.Text -and (Test-Path -LiteralPath $txtDest.Text)) {
    $dlg.SelectedPath = $txtDest.Text
  }
  if ($dlg.ShowDialog($form) -eq [System.Windows.Forms.DialogResult]::OK) {
    $txtDest.Text = $dlg.SelectedPath
  }
  $dlg.Dispose()
})

$btnOpenFolder.Add_Click({
  $target = $txtDest.Text.Trim()
  if (-not $target) { return }
  try {
    if (-not (Test-Path -LiteralPath $target)) {
      New-Item -ItemType Directory -Path $target -Force | Out-Null
    }
    Start-Process 'explorer.exe' -ArgumentList ('"' + $target + '"')
  } catch {
    [System.Windows.Forms.MessageBox]::Show("Não foi possível abrir a pasta: $($_.Exception.Message)", "SinistroFlow", 'OK', 'Warning') | Out-Null
  }
})

$btnUninstall.Add_Click({
  $ask = [System.Windows.Forms.MessageBox]::Show(
    "Deseja remover o auxiliar do Windows?\`n\`nOs arquivos já salvos em $($txtDest.Text) NÃO serão apagados.",
    "Desinstalar Arquivador SinistroFlow",
    'YesNo',
    'Question'
  )
  if ($ask -ne [System.Windows.Forms.DialogResult]::Yes) { return }

  try {
    foreach ($regKey in @(
      "HKCU:\\Software\\Google\\Chrome\\NativeMessagingHosts\\$HostName",
      "HKCU:\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\$HostName",
      "HKCU:\\Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\$HostName"
    )) {
      if (Test-Path -LiteralPath $regKey) {
        Remove-Item -LiteralPath $regKey -Recurse -Force -ErrorAction SilentlyContinue
      }
    }
    foreach ($f in @($ExePath, $CsPath, $ManifestPath, (Join-Path $InstallDir 'sinistroflow_archiver_host.py'), (Join-Path $InstallDir 'sinistroflow_archiver_host.bat'))) {
      if (Test-Path -LiteralPath $f) {
        Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue
      }
    }
    Append-GuiLog "[OK] Auxiliar removido do Windows e do registro do Chrome. Seus arquivos arquivados foram preservados."
    $progressBar.Value = 0
    [System.Windows.Forms.MessageBox]::Show(
      "Desinstalação concluída com sucesso. Todos os documentos salvos na sua pasta foram preservados.",
      "SinistroFlow",
      'OK',
      'Information'
    ) | Out-Null
  } catch {
    Append-GuiLog "[ERRO] Falha ao desinstalar: $($_.Exception.Message)"
    [System.Windows.Forms.MessageBox]::Show("Erro ao desinstalar: $($_.Exception.Message)", "SinistroFlow", 'OK', 'Error') | Out-Null
  }
})

$btnClose.Add_Click({ $form.Close() })

$btnInstall.Add_Click({
  $rawIds = $txtExtId.Text.Trim()
  $validIds = New-Object System.Collections.Generic.List[string]
  foreach ($part in ($rawIds -split '[,;\\s]+')) {
    $cleanId = $part.Trim().ToLowerInvariant()
    if ($cleanId -match '^[a-p]{32}$' -and (-not $validIds.Contains($cleanId))) {
      $validIds.Add($cleanId) | Out-Null
    }
  }
  if ($validIds.Count -eq 0) {
    [System.Windows.Forms.MessageBox]::Show(
      "Informe um ID válido da extensão Chrome (32 letras minúsculas de 'a' a 'p').\`n\`nVocê pode copiar o ID em chrome://extensions no cartão da extensão SinistroFlow.",
      "ID da Extensão Necessário",
      'OK',
      'Warning'
    ) | Out-Null
    return
  }

  $destDir = ($txtDest.Text.Trim()).TrimEnd('\\', '/')
  if ($destDir.Length -eq 2 -and $destDir[1] -eq ':') { $destDir = $destDir + '\\' }
  if (-not $destDir -or -not [IO.Path]::IsPathRooted($destDir)) {
    [System.Windows.Forms.MessageBox]::Show(
      "Informe um caminho completo válido para a pasta de destino (exemplo: D:\\ARQUIVOS_WHATSAPP).",
      "Pasta Inválida",
      'OK',
      'Warning'
    ) | Out-Null
    return
  }

  $btnInstall.Enabled = $false
  $btnUninstall.Enabled = $false
  $txtLog.Clear()
  $progressBar.Value = 10

  try {
    Append-GuiLog "=== Iniciando instalação nativa Windows v$AppVersion (Zero Python) ==="
    if (-not (Test-Path -LiteralPath $InstallDir)) {
      New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
    }

    # Step 1: Locate built-in Windows .NET compiler
    $csc = Find-CscCompiler
    if (-not $csc) {
      throw "Compilador .NET Framework 4.x (csc.exe) nao encontrado em C:\\Windows\\Microsoft.NET."
    }
    Append-GuiLog "[OK] Compilador nativo Windows encontrado: $csc"
    $progressBar.Value = 25

    # Stop any running previous instance of SinistroFlowArchiver.exe before overwriting
    Get-Process -Name 'SinistroFlowArchiver' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 200

    # Step 2: Decode C# source and compile SinistroFlowArchiver.exe
    $csCleanB64 = ($CSharpSourceB64 -replace '\\s+', '')
    $csSource = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($csCleanB64))
    [IO.File]::WriteAllText($CsPath, $csSource, (New-Object System.Text.UTF8Encoding($false)))

    Append-GuiLog "[...] Compilando executavel nativo SinistroFlowArchiver.exe..."
    $cscArgs = @(
      '/nologo',
      '/optimize+',
      '/target:exe',
      ('/out:' + $ExePath),
      '/r:System.dll',
      '/r:System.Core.dll',
      '/r:System.Web.Extensions.dll',
      '/r:System.Windows.Forms.dll',
      $CsPath
    )
    $compOut = & $csc @cscArgs 2>&1
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $ExePath)) {
      throw "Falha ao compilar executavel nativo: $($compOut -join ' | ')"
    }
    Append-GuiLog "[OK] Executavel nativo compilado com sucesso em $ExePath"
    $progressBar.Value = 50

    # Step 3: Write Chrome Native Messaging manifest (UTF-8 WITHOUT BOM — mandatory for Chrome!)
    $allowedOrigins = New-Object System.Collections.Generic.List[string]
    foreach ($id in $validIds) {
      $allowedOrigins.Add("chrome-extension://$id/") | Out-Null
    }
    $manifestHash = @{
      name = $HostName
      description = 'SinistroFlow Arquivador Automatico WhatsApp (Nativo Windows)'
      path = $ExePath
      type = 'stdio'
      allowed_origins = [string[]]$allowedOrigins.ToArray()
    }
    $jsSer = New-Object System.Web.Script.Serialization.JavaScriptSerializer
    $manifestJson = $jsSer.Serialize($manifestHash)
    [IO.File]::WriteAllText($ManifestPath, $manifestJson, (New-Object System.Text.UTF8Encoding($false)))
    Append-GuiLog "[OK] Manifesto Native Messaging gravado (UTF-8 sem BOM) para $($validIds.Count) ID(s)."
    $progressBar.Value = 65

    # Step 4: Register HKCU for Google Chrome (+ Edge/Brave compatibility, zero admin needed)
    foreach ($regKey in @(
      "HKCU:\\Software\\Google\\Chrome\\NativeMessagingHosts\\$HostName",
      "HKCU:\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\$HostName",
      "HKCU:\\Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\$HostName"
    )) {
      New-Item -Path $regKey -Force | Out-Null
      Set-ItemProperty -Path $regKey -Name '(default)' -Value $ManifestPath -Force
    }
    Append-GuiLog "[OK] Registro HKCU do Google Chrome configurado (sem necessidade de Administrador)."
    $progressBar.Value = 75

    # Step 5: Configure destination directory inside native host database (via env var — 100% safe for backslashes/spaces)
    $env:SF_TARGET_DEST = $destDir
    $setOut = & $ExePath --set-dest-env 2>&1
    Remove-Item Env:SF_TARGET_DEST -ErrorAction SilentlyContinue
    if ($LASTEXITCODE -ne 0) {
      throw "Nao foi possivel gravar na pasta de destino ($destDir): $($setOut -join ' ')"
    }
    Append-GuiLog "[OK] Pasta de destino validada com permissao de gravacao: $destDir"
    $progressBar.Value = 85

    # Step 6: Run built-in full self-test (chunks, SHA-256 deduplication, phone separation)
    $testOut = & $ExePath --self-test 2>&1
    if ($LASTEXITCODE -ne 0 -or (($testOut -join ' ') -notmatch 'SINISTROFLOW_ARCHIVER_SELFTEST_OK')) {
      throw "Autoteste interno falhou: $($testOut -join ' ')"
    }
    Append-GuiLog "[OK] Autoteste de gravacao, SHA-256 e separacao de clientes aprovado."
    $progressBar.Value = 95

    # Step 7: Test REAL Chrome Native Messaging 4-byte binary framing handshake
    $pingRes = Test-NativeMessagingHandshake $ExePath
    Append-GuiLog "[OK] Handshake binario Native Messaging aprovado (versao $($pingRes.hostVersion) - $($pingRes.runtimeLabel))."
    $progressBar.Value = 100
    Append-GuiLog "=== INSTALACAO CONCLUIDA COM SUCESSO! ==="

    [System.Windows.Forms.MessageBox]::Show(
      "Instalação concluída e testada com sucesso!\`n\`n" +
      "• Executável nativo: SinistroFlowArchiver.exe (Zero Python)\`n" +
      "• Pasta dos arquivos: $destDir\`n" +
      "• Extensão autorizada: $($validIds -join ', ')\`n\`n" +
      "Próximo passo: volte ao Google Chrome, abra a aba 'Arquivador WhatsApp' no CRM e clique em Atualizar (ou recarregue o WhatsApp Web com F5).",
      "SinistroFlow — Tudo Pronto!",
      'OK',
      'Information'
    ) | Out-Null
  } catch {
    $progressBar.Value = 0
    $errMsg = $_.Exception.Message
    Append-GuiLog "[ERRO] $errMsg"
    Append-GuiLog "Log completo salvo em: $LogPath"
    [System.Windows.Forms.MessageBox]::Show(
      "Ocorreu um problema durante a instalação:\`n\`n$errMsg\`n\`nO log completo foi salvo em:\`n$LogPath",
      "Erro na Instalação — SinistroFlow",
      'OK',
      'Error'
    ) | Out-Null
  } finally {
    $btnInstall.Enabled = $true
    $btnUninstall.Enabled = $true
  }
})

$form.Add_Shown({
  $form.Activate()
  Run-ExtensionDetection
})

[void]$form.ShowDialog()
`;
}

function buildSelfContainedAsciiBat(ps1PayloadB64: string): string {
  // 100% PURE ASCII (every byte < 128) so cmd.exe NEVER crashes regardless of Windows codepage,
  // zero parenthesized if-blocks so cmd.exe never misparses inner PowerShell parentheses,
  // and 100% self-contained so it works even if double-clicked directly inside a ZIP preview!
  return [
    '@echo off',
    'setlocal',
    'set "SF_BAT=%~f0"',
    'where powershell >nul 2>nul',
    'if errorlevel 1 goto :no_ps',
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -Command "$p=$env:SF_BAT; $lines=[IO.File]::ReadAllLines($p); $s=[Array]::IndexOf($lines,\'::===SF_PAYLOAD_B64_START===\')+1; $e=[Array]::IndexOf($lines,\'::===SF_PAYLOAD_B64_END===\'); if($s -le 0 -or $e -le $s){ throw \'Arquivo do instalador incompleto.\' }; $b64=($lines[$s..($e-1)] -join \'\'); $ps1=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64)); $tmp=Join-Path $env:TEMP (\'sf_inst_\' + [Guid]::NewGuid().ToString(\'N\') + \'.ps1\'); [IO.File]::WriteAllText($tmp,$ps1,(New-Object System.Text.UTF8Encoding($true))); try { & $tmp } finally { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }"',
    'if not errorlevel 1 exit /b 0',
    'echo.',
    'echo [AVISO] Nao foi possivel abrir a janela silenciosamente. Tentando em modo visivel...',
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -Command "$p=$env:SF_BAT; $lines=[IO.File]::ReadAllLines($p); $s=[Array]::IndexOf($lines,\'::===SF_PAYLOAD_B64_START===\')+1; $e=[Array]::IndexOf($lines,\'::===SF_PAYLOAD_B64_END===\'); $b64=($lines[$s..($e-1)] -join \'\'); $ps1=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64)); $tmp=Join-Path $env:TEMP (\'sf_inst_dbg_\' + [Guid]::NewGuid().ToString(\'N\') + \'.ps1\'); [IO.File]::WriteAllText($tmp,$ps1,(New-Object System.Text.UTF8Encoding($true))); try { & $tmp } finally { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }"',
    'pause',
    'exit /b 1',
    ':no_ps',
    'echo [ERRO] PowerShell nao encontrado neste computador Windows.',
    'pause',
    'exit /b 1',
    '::===SF_PAYLOAD_B64_START===',
    ps1PayloadB64,
    '::===SF_PAYLOAD_B64_END===',
    '',
  ].join('\r\n');
}

export function getWindowsArchiverFiles(): WindowsArchiverBundleFiles {
  const csharpSource = buildNativeArchiverCSharpSource();
  const csharpB64 = utf8ToBase64Wrapped(csharpSource);
  const ps1GuiScript = buildPowerShellGuiInstallerScript(csharpB64);
  const ps1B64 = utf8ToBase64Wrapped(ps1GuiScript);
  const selfContainedBat = buildSelfContainedAsciiBat(ps1B64);

  const readme = `SINISTROFLOW — ARQUIVADOR AUTOMÁTICO WHATSAPP (INSTALADOR NATIVO WINDOWS v${WINDOWS_ARCHIVER_VERSION})
========================================================================================

NOVIDADE DA VERSÃO ${WINDOWS_ARCHIVER_VERSION} (100% SEM PYTHON):
- Não precisa instalar Python nem baixar nada da internet.
- Arquivo único autossuficiente: funciona tanto extraído quanto clicado direto dentro do ZIP.
- Abre uma janela gráfica nativa do Windows (sem tela preta piscando).
- Detecta automaticamente o ID da extensão SinistroFlow no seu Google Chrome.
- Compila um executável nativo (SinistroFlowArchiver.exe) em ~2 segundos usando o .NET
  que já vem de fábrica em todo Windows 10 e Windows 11.
- Executa autoteste completo de gravação, SHA-256, separação por telefone e teste real de
  comunicação binária Native Messaging com o Chrome.

COMO INSTALAR (2 PASSOS):
1. Certifique-se de que a extensão SinistroFlow Mini CRM (v4.0.0) já está instalada no
   Google Chrome (chrome://extensions).
2. Dê duplo clique em "Instalar_Arquivador_SinistroFlow.bat".
   - Se o Windows SmartScreen exibir "O Windows protegeu o computador", clique em
     "Mais informações" e depois em "Executar assim mesmo".
   - Na janela visual, confira o ID detectado automaticamente, escolha a pasta de destino
     (padrão: D:\\ARQUIVOS_WHATSAPP) e clique em "Instalar e Testar".

ESTRUTURA DE PASTAS CRIADA AUTOMATICAMENTE:
D:\\ARQUIVOS_WHATSAPP\\
  └── 2026\\
      └── Nome do cliente - 11999998888\\
          └── 2026-11-25\\
              ├── Documentos\\
              ├── Imagens\\
              ├── Vídeos\\
              └── Áudios\\
  └── registro_arquivos.csv  (abre direto no Excel)

SEGURANÇA E PRIVACIDADE:
- 100% local, zero nuvem, zero IA e zero portas de rede abertas.
- Acesso restrito exclusivamente ao ID da sua extensão Chrome via Native Messaging (HKCU).
- Nenhum texto de conversa é salvo no banco local — apenas metadados dos arquivos.
- Proteção contra duplicidade (ID da mensagem + SHA-256) e nunca sobrescreve arquivos.
- Para desinstalar a qualquer momento, abra o mesmo instalador e clique em "Desinstalar"
  (os documentos já salvos na sua pasta nunca são apagados).
`;

  return {
    'Instalar_Arquivador_SinistroFlow.bat': selfContainedBat,
    'SinistroFlowArchiver.cs': csharpSource,
    'LEIA-ME_INSTALACAO.txt': readme,
  };
}
