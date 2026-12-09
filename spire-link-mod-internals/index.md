# Mod 為什麼讀得到遊戲

- URL: https://blog.pingchun.me/spire-link-mod-internals/
- Date: 2026-12-09
- Categories: 開發筆記 / 工具
- Tags: #Side Project #開源 #遊戲

> Spire Link 在《殺戮尖塔 2》裡開了一個本機 API。從 mod 載入、主執行緒排隊，到真遊戲重播，記下它怎麼讀狀態、送操作和驗收。

幫《殺戮尖塔 2》寫 mod 的時候，我把遊戲載入 mod 的流程整個讀過一遍，結果有點嚇人。mod 跟遊戲本體跑在同一個 process 裡，也就是同一個執行中的程式，中間沒有權限邊界，遊戲自己碰得到的東西，mod 全都碰得到。

那個 mod 叫 Spire Link。當初我想讓 AI 打這個遊戲，可是遊戲沒有開 API，外面的程式不知道現在手上有哪幾張牌，只好自己做一個。它在遊戲裡開一個只有本機連得到的 HTTP API，外部程式可以讀目前的畫面和狀態，也可以送出「出這張牌」「選這條路」這類操作，mod 本身不做任何決定。讓 AI 打牌的前因後果寫在[另一篇](/slay-the-spire-2-ai-a10/)，這篇只講 mod 怎麼接上遊戲。

<!--more-->

> 遊戲端的行為是我讀反編譯結果整理出來的，文中只寫型別和方法名稱，不貼遊戲的程式碼。Spire Link 自己的程式碼是 MIT 授權，片段會連到 [GitHub 上的 spire-link](https://github.com/PingChunChung/spire-link)。內容以遊戲 v0.107.1 為準，之後的版本可能會變。

# 遊戲載入 mod 的流程

簡單講，遊戲啟動時會掃描指定資料夾，把 mod 的程式直接載進遊戲自己的執行環境裡一起跑。《殺戮尖塔 2》是用 Godot 引擎加 C# 寫的，遊戲邏輯編譯在 `sts2.dll` 裡。啟動時 `ModManager.Initialize` 會去找執行檔旁邊的 `mods` 資料夾，Steam 有啟動的話再加上 Workshop 訂閱的項目。

掃描會一路往子資料夾走，而且每一個副檔名是 `.json` 的檔案都會被當成 manifest（mod 的描述檔）讀一次。這件事我是被 log 教育的，Spire Link 一開始把設定檔取名 `SpireLink.config.json` 放在 DLL 旁邊，遊戲每次啟動都在 log 裡抱怨這個 manifest 缺 `id` 欄位。後來設定檔改用 `.cfg` 副檔名（內容還是 JSON），也整個搬出 `mods` 資料夾。

manifest 裡的 `id` 決定遊戲要找哪個 DLL，`id` 寫 `SpireLink`，遊戲就去同一個資料夾找 `SpireLink.dll`。真正載入前還有幾道門檻，玩家要先在遊戲裡同意過載入 mod 的警告，同一個 `id` 不能載兩次，`min_game_version` 不能比目前的遊戲新，相依的 mod 要先載好。遊戲開起來之後才放進去的 mod 不會載入，已經載入的 DLL 也沒辦法卸載，改完 mod 一定要重開遊戲。

通過門檻之後，遊戲把 mod 的 DLL 載進自己所在的那個載入空間，也就是遊戲本體用的 `AssemblyLoadContext`。接著有兩條路，mod 如果有指定一個初始化方法（掛 `ModInitializerAttribute`），遊戲就呼叫它，之後的事 mod 自己處理；沒有的話，遊戲幫它把裡面的 Harmony 補丁全部套上（`PatchAll`，Harmony 後面會講）。Spire Link 走前面那條路，入口是 `[ModInitializer("Initialize")]` 掛在 [`SpireLinkMod.cs`](https://github.com/PingChunChung/spire-link/blob/main/src/SpireLinkMod.cs) 的類別上。

還有個貼心的設計。遊戲掛了 `AssemblyResolve` 事件，mod 要找 `sts2` 或 `0Harmony` 卻解析失敗時，遊戲會把自己手上那份交出去。Spire Link 也因此只在編譯時參考遊戲目錄裡的 DLL，不把遊戲的檔案打包出去。不過這不代表舊版編譯的 mod 一定相容，遊戲改了 mod 用到的東西照樣會壞。

```mermaid
graph TD
    A[遊戲啟動<br/>ModManager.Initialize] --> B[掃描 mods 與 Workshop<br/>每個 .json 都當 manifest]
    B --> C{同意過 mod 警告？<br/>id 沒重複？版本與相依 OK？}
    C -->|否| X[標成停用或失敗]
    C -->|是| D[載進遊戲自己的<br/>AssemblyLoadContext]
    D --> E{有 ModInitializer？}
    E -->|有| F[呼叫 SpireLinkMod.Initialize]
    E -->|沒有| G[Harmony PatchAll]
    F --> H[讀設定、裝兩個補丁<br/>接上每幀回呼、開 HTTP 伺服器]
```

# 同一個 process，沒有權限邊界

[`AssemblyLoadContext`](https://learn.microsoft.com/dotnet/api/system.runtime.loader.assemblyloadcontext) 在 .NET 裡是拿來分開組件、處理版本解析的，它不管權限。舊的 .NET Framework 有一套在同一個 process 裡限制程式權限的機制，叫 [Code Access Security](https://learn.microsoft.com/dotnet/core/compatibility/core-libraries/5.0/code-access-security-apis-obsolete)，.NET Core 之後已經不支援。遊戲又把 mod 載進自己那個 context，結果就是 mod 看到的型別，就是遊戲正在用的那些，`RunManager.Instance` 這種全域共用的物件直接拿得到 ~~等於把家裡鑰匙放在門口地墊下~~。就算 mod 被載進另一個 context，也只是型別分開，權限一樣沒有隔開。

從我讀到的部分看，遊戲對 mod 的處理方式是揭露，log 會寫一行 `RUNNING MODDED`，多人連線時比對雙方影響玩法的 mod 清單，偵測到 mod 時改用另一組存檔。我讀過的載入流程裡，沒有另外限制 mod 的存取範圍。Spire Link 碰遊戲的方式，大致分成下面三種。

## 直接呼叫公開 API

遊戲裡很多 `public` 成員本來是給它自己的 UI 層用的，mod 一樣叫得到。Spire Link 出牌時把 `PlayCardAction` 排進遊戲的動作佇列，結束回合叫 `PlayerCmd.EndTurn`，選地圖節點叫地圖畫面的 `OnMapPointSelectedLocally`。這些都是玩家按下去之後遊戲本來就會走的路。遊戲甚至留了一個名字直接寫著 debug 用的 `RunManager.DebugOnlyGetState()`，整局的狀態從這裡一次拿到。

## 用反射讀私有欄位

C# 的 `private` 只是編譯時的規則，執行時用反射照樣讀得到。像選牌畫面是不是已經選完、某張卡現在能不能點，遊戲沒有公開，Spire Link 就照欄位名稱直接去讀（[`Link/Nodes.cs`](https://github.com/PingChunChung/spire-link/blob/main/src/Link/Nodes.cs)）：

```csharp
public static object? Field(object? owner, string name)
{
    const BindingFlags flags = BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;
    for (var type = owner?.GetType(); type != null; type = type.BaseType)
        if (type.GetField(name, flags) is { } field) return field.GetValue(owner);
    return null;
}
```

代價是這些依賴都寫在字串裡。遊戲哪天把欄位改名，編譯器不會提醒，函式只會安靜地回傳 `null`，某個畫面突然讀不到選項，比直接當掉還難抓。

## 走訪場景樹

Godot 把畫面上每個東西組成一棵節點樹，從 `Engine.GetMainLoop()` 拿到根節點，就能一路往下找。Spire Link 判斷玩家正在看哪個畫面，就是在這棵樹上找特定型別、而且看得見的節點。

按鈕也是節點。遊戲的可點擊元件有一個公開的 `ForceClick`，走的是跟玩家放開滑鼠一樣的流程。事件選項、營火、確認選牌，Spire Link 幾乎都是找到那顆按鈕然後 `ForceClick`，之後的動畫、同步和存檔全交給遊戲處理。

# Harmony：在執行期改接遊戲的方法

前面幾招都是「用」遊戲既有的東西，[Harmony](https://harmony.pardeike.net/v2/articles/patching.html) 則是去「改」。它是 .NET 遊戲 mod 圈常見的補丁函式庫，遊戲自己就帶著。用法是指定一個遊戲方法，掛上 prefix（在原方法之前執行，回傳 `false` 可以整個跳過原方法）、postfix（在原方法之後執行，可以改回傳值）或 finalizer（在原方法之後執行，跟 finally 一樣不管有沒有例外都會跑，可以吞掉例外）。

Spire Link 只打了兩個補丁，剛好是兩種典型用途。

第一個修的是遊戲自己的 bug（[`SpireLinkMod.CardGridGuard.cs`](https://github.com/PingChunChung/spire-link/blob/main/src/SpireLinkMod.CardGridGuard.cs)）。在某些卡片張數下，捲動選牌畫面的卡片格，每一幀都會丟出例外，捲動位置也寫不進去。原因是卡片格捲動時會回收列，張數不是每列張數的倍數時，比較短的那列可能被搬到長列上面，`NCardGrid.UpdateGridNavigation` 算鍵盤焦點的上方鄰居時沒檢查上一列夠不夠長，就索引越界。補丁的 prefix 先讀出各列長度，一致就讓原方法照跑，不一致就自己算好鄰居、跳過原方法；再掛一個 finalizer 當保險，prefix 沒料到的情況還是丟出越界例外的話，就把它吞掉。

第二個跟快速模式有關（[`SpireLinkMod.PunchOffGuard.cs`](https://github.com/PingChunChung/spire-link/blob/main/src/SpireLinkMod.PunchOffGuard.cs)）。Spire Link 有一個預設關閉的快速模式，借用遊戲內建測試機器人的開關跳過各種等待。事件「重拳出击」有一段兩個敵人輪流互毆的裝飾動畫，寫法是一個迴圈，每輪等動畫、再等一小段時間。平常這個等待會真的讓出幾幀；等待被跳過時會直接完成，迴圈一次都不讓出主執行緒，整個遊戲就凍住了，遊戲自己的動畫速度設成 Instant 時也一樣。補丁只有一個 prefix，判斷等待會被跳過時，直接回傳一個已完成的 `Task`，整段互毆動畫不跑，事件的選項和戰鬥不受影響。

# HTTP 請求要排隊到主執行緒

這段是寫外部工具最容易踩的坑。Godot 的 [Thread-safe APIs](https://docs.godotengine.org/en/stable/tutorials/performance/thread_safe_apis.html) 文件寫明，運作中的場景樹不是執行緒安全的，要從主執行緒操作。可是 .NET 的 `HttpListener` 收到請求後，處理程式跑在執行緒池上。直接在 HTTP 那條執行緒上讀節點、點按鈕，運氣好讀到半新半舊的狀態，運氣不好遊戲直接崩潰。

Spire Link 在兩邊中間放了一個佇列。初始化時把一個函式接到場景樹的 `ProcessFrame` 訊號，Godot 每一幀都會在主執行緒呼叫它一次，它每幀最多從佇列取 8 個工作出來執行。任何要碰遊戲的程式碼都包成工作丟進這個佇列，HTTP 那邊拿回一個 `Task` 等它完成。每個工作都包了 try/catch，避免工作拋出的例外直接傳到遊戲每一幀的更新裡。

操作請求還多一道關卡。同一時間只放一個操作進去，排進主執行緒之後先重新讀一次狀態，核對客戶端附上的狀態版本，確認這個操作還在可選清單裡，才真的呼叫遊戲。外部程式背後如果是 LLM，看完狀態可能要想好幾秒，版本對不上就直接拒絕，不會把舊的決定套到新的畫面上。

等待也有上限。工作排進主執行緒佇列後，5 秒內還沒開始執行就取消，已經開始的操作不會被取消。操作送出後，mod 會反覆讀狀態，等到狀態變了、遊戲可以再操作，而且穩定一小段時間才算完成；這段等待超過客戶端給的期限，或整個請求 20 秒還沒有結果，都先回 HTTP 202。202 只代表還沒確認，操作可能已經生效，客戶端之後拿同一個 request id 回來查，不要重送一個新的。

```mermaid
graph TD
    C[外部程式送出操作<br/>POST /v1/actions] --> H[HTTP 執行緒<br/>驗 API key、一次只放一個操作]
    H --> Q[主執行緒佇列]
    Q --> M[Godot 主執行緒<br/>每幀最多取 8 個工作]
    M --> V{重新讀狀態<br/>版本相符、操作還在清單裡？}
    V -->|否| R[拒絕，請客戶端重新讀狀態]
    V -->|是| G[呼叫遊戲<br/>ForceClick、PlayCardAction、EndTurn]
    G --> S{期限內狀態變了<br/>可操作且穩定？}
    S -->|是| O[回傳完成與新狀態]
    S -->|否| P[回 202 待確認<br/>之後用 request id 查]
```

主執行緒要是卡死，佇列就不會被消化，所以另有一條背景執行緒當看門狗，超過 10 秒沒有新的一幀就記一筆，而且刻意不碰場景樹，因為卡住的正是場景樹的主人。

# 只聽 127.0.0.1，還要 API key

這個 API 能讀整局狀態，也能代替玩家出牌、選路、領獎勵。拿到金鑰的程式，就能透過 API 做這些已經開放的操作，所以入口要鎖好。

HTTP 伺服器只綁 `127.0.0.1`，同一個網路裡的其他電腦連不進來（[`SpireLinkMod.cs`](https://github.com/PingChunChung/spire-link/blob/main/src/SpireLinkMod.cs)）：

```csharp
_listener.Prefixes.Add($"http://127.0.0.1:{_configuration.Port}/");
```

只限本機還不夠，同一台電腦上會發 HTTP 請求的東西很多，瀏覽器裡的網頁也能對 127.0.0.1 發請求。所以除了 `/health`，每個端點都要帶 `Authorization: Bearer <api_key>`。金鑰在第一次啟動時用 32 位元組的亂數產生，存在使用者資料夾裡的 `SpireLink.cfg`，比對用固定時間的演算法，請求本體上限 64 KiB。不用驗證的 `/health` 連錯誤訊息原文都不放，因為裡面可能帶著本機路徑。

裝好 Release、啟動遊戲之後，從設定檔取出金鑰，就可以這樣試：

```bash
curl http://127.0.0.1:15528/health
curl -H "Authorization: Bearer <api_key>" "http://127.0.0.1:15528/v1/observe?detail=compact"
```

這個設計也有擋不住的情況，任何用你的帳號跑起來的程式都讀得到那個設定檔，所以只接自己信得過的程式。金鑰外流的話，關掉遊戲、刪掉設定檔再開一次，mod 就會產生新的金鑰。

# 從 STS2MCP 到重寫

最早的橋接程式衍生自 MIT 授權的開源 mod [STS2MCP](https://github.com/Gennadiyev/STS2MCP)，第一個版本就把它的狀態讀取和操作程式碼整包帶進來，我再自己加上版本保護、量測和紀錄。準備公開時，我不想把一大半別人的程式碼換個名字上架，就決定整份重寫，順便把讀取和操作整理成同一套寫法。現在公開的 Spire Link 是新的 repo、新的 git 歷史，裡面沒有上游的程式碼。重寫一樣是交給 AI agent 做，我負責驗收。

重寫最怕的是悄悄改壞。某個畫面讀錯一個欄位，外部程式就會做出錯的決定，而且不會有任何錯誤訊息。

# 用 A10 勝局驗收

驗收分兩步，第一步是影子比對。重寫期間，mod 裡同時留著新舊兩套讀取程式，每次讀狀態兩邊各算一次，再逐欄比較。在真遊戲跑完一整局，總共比了 18,810 次，有 181 次不一樣，全部落在同一個地方，也就是抽牌堆裡同分的牌排列順序不同。舊程式的排序不穩定，新程式刻意改成穩定排序，同 id 但升級狀態不同的牌（例如防御和防御+）就可能換位置；抽牌堆對外輸出前還會照固定規則重排，外部程式看到的結果不受影響。

第二步是拿[AI 打通 A10 那篇](/slay-the-spire-2-ai-a10/)的首勝種子 HUNTSSEED6019 來重播。那一局是在無頭版（不開畫面、直接跑遊戲規則程式的版本）打的，紀錄裡有每一個透過 API 送出的操作。重播程式在真遊戲裡用同一個種子開局，照紀錄一步一步透過 Spire Link 送出去。

我前後重播了三輪。第一輪操作還走舊程式，只開影子比對；第二輪改由新程式執行操作；第三輪是刪掉上游程式碼、改名成 Spire Link 之後的版本。三輪都打到第 49 層、血量 54/90，跟原局一樣，24 場戰鬥結束時的檢查點也都跟先前一次重播建立的參考檔相符。重播工具最後停在結局，原局這裡已經是結算畫面，真遊戲在結算前會先出現結局角色「建筑师」，畫面對不上就停下來，不影響前面戰鬥的比對。

每輪重播紀錄一共 1,110 行，跟 AI 那篇寫的 974 個決定算法不同。實際完成的操作是 1,108 個，0 個失敗，其中 1,093 個照原紀錄重播，15 個是補接，也就是真遊戲多要求、無頭版沒出現過的點擊，例如獎勵領完之後的「繼續」；另外 2 行是真遊戲已經不再要求的確認，直接略過。相鄰兩輪逐步比對畫面、樓層、血量和操作，差異都是 0。

這個驗證的範圍有限，只有一局、只在遊戲 v0.107.1、只有單人模式，三輪也是同一局的三次重播。整局重播驗證的是改名後的版本，之後為了上架又改了設定檔位置和幾處審查時抓到的問題，這些修改不在這次重播的範圍裡。

> Spire Link 只支援單人模式，偵測到多人局時狀態只會回 `unsupported`。manifest 也誠實標了 `affects_gameplay: true`，多人連線時，雙方影響玩法的 mod 清單不一致，遊戲就會拒絕連線。遊戲更新之後，用字串指名的私有欄位和方法可能悄悄失效，目前只在 v0.107.1 驗證過。

---

整套東西裡最勞碌的大概就是 Spire Link，一局一千多個操作照單全收，打完還被我叫去真遊戲重播三遍，mod 要是會抱怨，應該早就丟例外給我了(?
