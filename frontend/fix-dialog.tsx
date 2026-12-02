const fs = require('fs');
const content = fs.readFileSync('src/app/workspace/cross-module-intelligence/page.tsx', 'utf8');

const oldStr = `<DialogFooter>
              {selectedSignal.status === 'active' && (
                <>
                  <Button variant="outline" onClick={() => handleAcknowledgeSignal(selectedSignal!.id)}>Acknowledge</Button>
                  <Button onClick={() => { setResolveNotes(''); setShowSignalDetail(true); }}>Resolve</Button>
                </>
              )}
              <Button variant="outline" onClick={() => setShowSignalDetail(false)}>Close</Button>
            </DialogFooter>`;

const newStr = `<DialogFooter>
              {selectedSignal.status === 'active' && (
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => handleAcknowledgeSignal(selectedSignal!.id)}>Acknowledge</Button>
                  <Button onClick={() => { setResolveNotes(''); setShowSignalDetail(true); }}>Resolve</Button>
                </div>
              )}
              <Button variant="outline" onClick={() => setShowSignalDetail(false)}>Close</Button>
            </DialogFooter>`;

const newContent = content.replace(oldStr, newStr);
fs.writeFileSync('src/app/workspace/cross-module-intelligence/page.tsx', newContent, 'utf8');
console.log('Done');