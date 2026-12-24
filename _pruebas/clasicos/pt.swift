import AppKit
let c=NSSpellChecker.shared
let W=try! JSONSerialization.jsonObject(with:FileHandle.standardInput.readDataToEndOfFile()) as! [String]
var o:[String]=[]
for w in W { let r=c.checkSpelling(of:w,startingAt:0,language:"pt_BR",wrap:false,inSpellDocumentWithTag:0,wordCount:nil); if r.length==0 {o.append(w)} }
print(String(data:try! JSONSerialization.data(withJSONObject:o),encoding:.utf8)!)
