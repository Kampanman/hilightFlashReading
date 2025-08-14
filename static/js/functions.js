/**
 * functions.js
 * Hilight Flash Reading アプリケーションのコアロジック
 * Reactを使用して構築されています。
 */

const { useState, useEffect, useRef } = React;

/**
 * 仕様に基づきテキストを処理する関数
 * @param {string} text - ファイルから読み込んだ生のテキスト
 * @returns {string[]} - ハイライト用に分割された文字列の配列
 */
const processText = (text) => {
  // 処理1: 改行を保持しつつ、テキストの塊（chunk）に分割
  const chunks = text.split(/(\r\n|\n)/);

  let finalSegments = [];

  // 各chunkを処理
  chunks.forEach(chunk => {
    // chunkが改行コードそのものの場合
    if (/^(\r\n|\n)$/.test(chunk)) {
      finalSegments.push(chunk);
      return; // 次のchunkへ
    }

    // chunkがテキストの場合、既存の分割・結合処理を適用
    if (chunk.length === 0) {
      return;
    }
    
    // 処理2: 句読点（「、」か「。」）で分割
    const segments = chunk.match(/[^、。]+[、。]?/g) || [];
    if (segments.length === 0) {
      return; // このchunkからは何も生成されない
    }

    // 処理2の続き: 短い要素（5文字以内）を次の要素と結合
    let mergedSegments = [];
    let i = 0;
    while (i < segments.length) {
      let currentSegment = segments[i];
      // 現在のセグメントが5文字以内で、かつ次のセグメントが存在する場合
      if (currentSegment.length <= 5 && i < segments.length - 1) {
        // 次のセグメントと結合
        mergedSegments.push(currentSegment + segments[i + 1]);
        i += 2; // 2つ分進める
      } else {
        mergedSegments.push(currentSegment);
        i += 1;
      }
    }

    // 処理3: 長い要素（全角換算40文字超）を30文字ずつに区切る
    mergedSegments.forEach(segment => {
      // 注意: 全角換算は簡略化し、単純な文字数で計算
      if (segment.length > 40) {
        for (let j = 0; j < segment.length; j += 30) {
          finalSegments.push(segment.substring(j, j + 30));
        }
      } else {
        finalSegments.push(segment);
      }
    });
  });
  
  // 空の要素が生成された場合を考慮してフィルタリング（ただし改行は保持）
  return finalSegments.filter(s => s.trim() !== '' || /^(\r\n|\n)$/.test(s));
};


/**
 * Reactアプリケーションのメインコンポーネント
 */
const App = () => {
  // --- State Hooks ---
  // ファイルが正常に読み込まれたか
  const [isFileLoaded, setFileLoaded] = useState(false);
  // 処理されたテキストの配列
  const [segments, setSegments] = useState([]);
  // 生のテキストコンテンツ
  const [rawText, setRawText] = useState("");
  // 再生中かどうかの状態
  const [isPlaying, setPlaying] = useState(false);
  // 現在ハイライトしているセグメントのインデックス
  const [currentIndex, setCurrentIndex] = useState(0);
  // ハイライトの切替間隔（ミリ秒）
  const [interval, setInterval] = useState(750);
  // ハイライトのモード
  const [mode, setMode] = useState("yellow"); // 'yellow', 'blue', 'blind'

  // --- Ref Hooks ---
  // 自動スクロールで参照するDOM要素の配列
  const segmentRefs = useRef([]);
  // タイマーのIDを保持
  const timerRef = useRef(null);

  // --- Effect Hooks ---

  // isPlaying の状態変化に応じてタイマーを開始/停止する
  useEffect(() => {
    if (isPlaying && segments.length > 0) {
      // タイマーを開始
      timerRef.current = setTimeout(() => {
        setCurrentIndex(prevIndex => {
          if (prevIndex < segments.length - 1) {
            return prevIndex + 1;
          } else {
            // 最後まで到達したら停止
            setPlaying(false);
            return prevIndex;
          }
        });
      }, interval);
    }
    // クリーンアップ関数
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [isPlaying, currentIndex, segments, interval]);

  // currentIndex が変化したら、該当の要素まで自動スクロールする
  useEffect(() => {
    if (isPlaying && segmentRefs.current[currentIndex]) {
      segmentRefs.current[currentIndex].scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  }, [currentIndex, isPlaying]);


  // --- Event Handlers ---

  /**
   * ファイル選択またはドロップ時の処理
   * @param {File} file - ユーザーが選択したファイル
   */
  const handleFileSelect = (file) => {
    // バリデーション: ファイル形式
    if (!file.type.startsWith('text/')) {
      alert('テキストファイル (.txt) を選択してください。');
      return;
    }
    // バリデーション: ファイルサイズ
    if (file.size > 65000) {
      alert(`ファイルサイズが大きすぎます。(最大65000bytes, 現在 ${file.size}bytes)`);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      setRawText(text); // 生テキストを保存
      setSegments(processText(text)); // 処理済みセグメントを保存
      setFileLoaded(true); // ファイル読み込み完了フラグ
    };
    reader.readAsText(file, 'UTF-8');
  };
  
  // ドラッグ＆ドロップ用のイベントハンドラ
  const handleDragOver = (e) => e.preventDefault();
  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };
  // ファイル選択ダイアログ用のハンドラ
  const handleFileInput = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelect(e.target.files[0]);
    }
  };

  // 再生/停止ボタンの処理
  const togglePlay = () => {
    if (segments.length === 0) return;
    // 最後まで再生し終わっていたら、先頭に戻してから再生
    if (currentIndex >= segments.length - 1) {
      setCurrentIndex(0);
    }
    setPlaying(!isPlaying);
  };

  // 先頭に戻るボタンの処理
  const handleReset = () => {
    setPlaying(false); // 念のため停止
    setCurrentIndex(0);
    // テキストエリアのスクロールも先頭に戻す
    const el = document.getElementById('text-display-area');
    if(el) el.scrollTop = 0;
  };

  // 切替間隔プルダウンの処理
  const handleIntervalChange = (e) => {
    setInterval(Number(e.target.value));
  };

  // モードプルダウンの処理
  const handleModeChange = (e) => {
    setMode(e.target.value);
  };

  // --- Render Logic ---

  // ファイルが読み込まれていない場合
  if (!isFileLoaded) {
    return (
      <div id="drop-zone" onDragOver={handleDragOver} onDrop={handleDrop}>
        <input type="file" id="file-input" accept=".txt" onChange={handleFileInput} className="hidden" />
        <label htmlFor="file-input" style={{cursor: 'pointer'}}>
          クリックしてテキストファイルを選択<br/>または<br/>ドラッグ＆ドロップ
        </label>
      </div>
    );
  }

  // ファイル読み込み後のメイン画面
  return (
    <div id="app-container">
      {/* ボディー02: 操作ボタン */}
      <div className="controls">
        <button onClick={togglePlay}>
          {isPlaying ? '停止する' : '再生する'}
        </button>
        {/* 「先頭に戻る」ボタンは、停止中にのみ表示 */}
        {!isPlaying && currentIndex > 0 && (
          <button onClick={handleReset}>先頭に戻る</button>
        )}
      </div>

      {/* ボディー03: 設定 */}
      <div className="controls">
        <select onChange={handleIntervalChange} value={interval} disabled={isPlaying}>
          <option value="750">切替間隔: 0.75秒</option>
          <option value="500">切替間隔: 0.5秒</option>
          <option value="300">切替間隔: 0.3秒</option>
          <option value="200">切替間隔: 0.2秒</option>
          <option value="150">切替間隔: 0.15秒</option>
        </select>
        <select onChange={handleModeChange} value={mode} disabled={isPlaying}>
          <option value="yellow">モード: イエローハイライト</option>
          <option value="blue">モード: ブルーハイライト</option>
          <option value="blind">モード: ブラインド</option>
        </select>
      </div>

      {/* ボディー04: テキスト表示エリア */}
      <div id="text-display-area">
        {segments.map((segment, index) => {
          let className = '';
          // 現在の再生位置がこのセグメントと一致する場合
          if (index === currentIndex) {
            // ただし、改行そのものはハイライトしない
            if (!/^(\r\n|\n)$/.test(segment)) {
              if (mode === 'blind') {
                className = 'highlight-blind';
              } else if (mode === 'yellow') {
                className = 'highlight-yellow';
              }
               else if (mode === 'blue') {
                className = 'highlight-blue';
              }
            }
          }
          
          // ブラインドモードで再生中の場合、ハイライト対象以外は透明にする
          if (mode === 'blind' && isPlaying) {
            className += ' blind-mode-text';
          }

          return (
            <span 
              key={index} 
              ref={el => segmentRefs.current[index] = el}
              className={className}
            >
              {segment}
            </span>
          );
        })}
      </div>
    </div>
  );
};

// ReactアプリケーションをDOMにレンダリング
ReactDOM.render(<App />, document.getElementById('root'));
