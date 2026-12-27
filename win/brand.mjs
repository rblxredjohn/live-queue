// Puts the icon, name and version into the finished .exe
import fs from 'node:fs';
import * as PE from 'pe-library';
import * as R from 'resedit';
const [, , file, ico] = process.argv;
const exe = PE.NtExecutable.from(fs.readFileSync(file)), res = PE.NtExecutableResource.from(exe);
R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, R.Data.IconFile.from(fs.readFileSync(ico)).icons.map((i) => i.data));
const v = R.Resource.VersionInfo.createEmpty(); const [a, b, c] = JSON.parse(fs.readFileSync('package.json', 'utf8')).version.split('.').map(Number); v.setFileVersion(a, b, c, 0, 1033); v.setProductVersion(a, b, c, 0, 1033);
v.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'Live Queue', FileDescription: 'Live Queue', InternalName: 'Live Queue', OriginalFilename: 'Live Queue.exe' }); v.outputToResourceEntries(res.entries);
const manifest = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0"><trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security></trustInfo><application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings><dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true</dpiAware></windowsSettings></application></assembly>';
res.entries.push({ type: 24, id: 1, lang: 1033, codepage: 1200, bin: new TextEncoder().encode(manifest).buffer });
res.outputResource(exe); fs.writeFileSync(file, Buffer.from(exe.generate()));
