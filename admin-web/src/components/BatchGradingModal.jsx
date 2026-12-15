import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Upload,
  Camera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Eye,
  Trash2,
  Play,
  Square,
  Volume2,
  VolumeX,
  RefreshCw,
  FlipHorizontal,
  Sparkles,
  Image as ImageIcon,
  Smartphone,
  Maximize2,
  Minimize2,
  Zap,
  ZapOff,
} from 'lucide-react';
import { chambaiApi, getSheetImageUrl } from '../api/chambaiApi';

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|bmp|tiff?)$/i;

const buildWarningsFromPhieu = (phieu) => {
  if (!phieu) return [];
  const warnings = [];
  if (!phieu.MaHocSinh) {
    warnings.push('Chưa khớp SBD / chưa gán học sinh');
  }
  if (!phieu.MaMaDe) {
    warnings.push('Chưa khớp mã đề');
  }
  const abnormalCount = (phieu.chi_tiet_bai_lam || []).filter((c) => c.CoBatThuong).length;
  if (abnormalCount > 0) {
    warnings.push(`Có ${abnormalCount} câu tô mờ hoặc tô đè nhiều ô`);
  }
  return warnings;
};

export const deriveSummaryFromPhieu = ({ filename, phieu, source = 'upload', existingId }) => {
  const warnings = buildWarningsFromPhieu(phieu);
  const isError = phieu?.TrangThai === 'XU_LY_LOI';
  const isWarning = !isError && (phieu?.TrangThai === 'CAN_XEM_LAI' || warnings.length > 0);
  return {
    id: existingId || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    maPhieu: phieu?.MaPhieu || null,
    filename,
    source,
    status: isError ? 'error' : isWarning ? 'warning' : 'success',
    warnings,
    error: null,
    phieu,
  };
};

const playFeedbackBeep = (kind = 'success') => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1174.66, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'warning') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(440, now + 0.11);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.27);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.31);
    }
    setTimeout(() => ctx.close().catch(() => { }), 450);
  } catch {
    // Bỏ qua nếu trình duyệt chặn audio context
  }
};

const normalizeTabKey = (tab) => {
  if (tab === 'camera' || tab === 'webcam') return 'webcam';
  return 'batch';
};

const isMobileViewport = () =>
  typeof window !== 'undefined' && window.innerWidth < 768;

export const BatchGradingModal = ({
  isOpen,
  initialTab = 'batch',
  exams = [],
  classes = [],
  defaultExamId = '',
  defaultClassId = '',
  latestUpdatedSheet = null,
  onOpenSheetDetail,
  onGraded,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState(() => normalizeTabKey(initialTab)); // 'batch' | 'webcam'

  // Cấu hình chung
  const [examId, setExamId] = useState(defaultExamId);
  const [classId, setClassId] = useState(defaultClassId);
  const [coSbd, setCoSbd] = useState(true);

  // State Batch Upload Ảnh
  const [queuedItems, setQueuedItems] = useState([]); // [{ id, file, name, size }]
  const [isDragging, setIsDragging] = useState(false);
  const [isGradingBatch, setIsGradingBatch] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, currentName: '' });
  const abortBatchRef = useRef(false);

  // State Webcam / Mobile Scanner
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const analysisCanvasRef = useRef(null);
  const prevFrameRef = useRef(null);
  const holdStartRef = useRef(null);
  const cooldownRef = useRef(false);

  const [cameras, setCameras] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [facingMode, setFacingMode] = useState('environment'); // 'environment' | 'user'
  const [isFullscreenScanner, setIsFullscreenScanner] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [autoCapture, setAutoCapture] = useState(false);
  const [mirrorPreview, setMirrorPreview] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isCapturingWebcam, setIsCapturingWebcam] = useState(false);
  const [webcamStatus, setWebcamStatus] = useState('idle'); // 'idle' | 'holding' | 'cooldown'
  const [holdPercent, setHoldPercent] = useState(0);
  const [latestWebcamItem, setLatestWebcamItem] = useState(null);

  // Bảng tổng kết phiên chấm (chung cả Upload hàng loạt & Webcam)
  const [sessionResults, setSessionResults] = useState([]);
  const [summaryFilter, setSummaryFilter] = useState('all'); // 'all' | 'issues'

  // Callback ref tự động gắn lại stream khi đổi giữa chế độ thu gọn và toàn màn hình
  const attachVideoRef = useCallback(
    (el) => {
      videoRef.current = el;
      if (el && streamRef.current && el.srcObject !== streamRef.current) {
        el.srcObject = streamRef.current;
        el.play().catch(() => {});
      }
    },
    [cameraReady, isFullscreenScanner]
  );

  // Đồng bộ tab & exam/class mặc định khi mở modal
  useEffect(() => {
    if (!isOpen) {
      setIsFullscreenScanner(false);
      return;
    }
    const norm = normalizeTabKey(initialTab);
    setActiveTab(norm);
    if (norm === 'webcam' && isMobileViewport()) {
      setIsFullscreenScanner(true);
    }
    if (!examId && defaultExamId) setExamId(defaultExamId);
    if (!classId && defaultClassId) setClassId(defaultClassId);
  }, [isOpen, initialTab, defaultExamId, defaultClassId]);

  // Cập nhật lại dòng trong bảng tổng kết nếu giáo viên sửa tay qua SheetDetailModal
  useEffect(() => {
    if (!latestUpdatedSheet?.MaPhieu) return;
    setSessionResults((prev) =>
      prev.map((item) => {
        if (item.maPhieu !== latestUpdatedSheet.MaPhieu) return item;
        return deriveSummaryFromPhieu({
          filename: item.filename,
          phieu: latestUpdatedSheet,
          source: item.source,
          existingId: item.id,
        });
      })
    );
    setLatestWebcamItem((prev) => {
      if (!prev || prev.maPhieu !== latestUpdatedSheet.MaPhieu) return prev;
      return deriveSummaryFromPhieu({
        filename: prev.filename,
        phieu: latestUpdatedSheet,
        source: prev.source,
        existingId: prev.id,
      });
    });
  }, [latestUpdatedSheet]);

  // --- QUẢN LÝ WEBCAM STREAM ---
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setTorchSupported(false);
    setTorchOn(false);
    prevFrameRef.current = null;
    holdStartRef.current = null;
    setHoldPercent(0);
  }, []);

  const startCamera = useCallback(
    async (deviceIdOverride = '', preferredFacing = facingMode) => {
      stopCamera();
      setCameraError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Trình duyệt hiện tại không hỗ trợ truy cập Camera trực tiếp. Bạn có thể bấm nút "Cam gốc HD" để chụp ảnh.');
        return;
      }
      try {
        const videoConstraint = deviceIdOverride
          ? {
              deviceId: { exact: deviceIdOverride },
              width: { ideal: 1920 },
              height: { ideal: 1440 },
            }
          : {
              facingMode: { ideal: preferredFacing },
              width: { ideal: 1920 },
              height: { ideal: 1440 },
            };

        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: false });
        } catch {
          // Fallback cấu hình cơ bản nếu thiết bị không hỗ trợ độ phân giải cao
          stream = await navigator.mediaDevices.getUserMedia({
            video: deviceIdOverride
              ? { deviceId: { exact: deviceIdOverride } }
              : { facingMode: { ideal: preferredFacing } },
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);

        const activeTrack = stream.getVideoTracks()[0];
        // Kiểm tra hỗ trợ đèn Flash (Torch) trên điện thoại
        try {
          const caps = activeTrack?.getCapabilities?.();
          setTorchSupported(Boolean(caps && caps.torch));
        } catch {
          setTorchSupported(false);
        }

        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        setCameras(videoInputs);

        const activeId = activeTrack?.getSettings?.().deviceId;
        if (activeId) setSelectedDeviceId(activeId);
      } catch (err) {
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setCameraError(
            'Bạn chưa cấp quyền Camera cho trang web. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép Camera, hoặc dùng nút "Cam gốc HD".'
          );
        } else if (err?.name === 'NotFoundError') {
          setCameraError('Không tìm thấy Camera trên thiết bị này.');
        } else {
          setCameraError(err?.message || 'Không thể khởi động Camera.');
        }
      }
    },
    [stopCamera, facingMode]
  );

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      // ignore if browser rejects torch constraint
    }
  }, [torchOn]);

  const handleFlipCamera = useCallback(() => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    setSelectedDeviceId('');
    startCamera('', nextFacing);
  }, [facingMode, startCamera]);

  // Chụp từ Camera gốc của điện thoại (fallback 12MP+ sắc nét tuyệt đối)
  const handleNativeCameraCapture = useCallback(
    async (fileList) => {
      const file = fileList?.[0];
      if (!file) return;
      if (!examId) {
        alert('Vui lòng chọn Đề thi trước khi chấm bài.');
        return;
      }
      try {
        setIsCapturingWebcam(true);
        const phieu = await chambaiApi.uploadSheet({
          maDeThi: Number(examId),
          maLop: classId ? Number(classId) : null,
          coSbd,
          file,
        });
        const summaryItem = deriveSummaryFromPhieu({
          filename: `Cam HD (${new Date().toLocaleTimeString('vi-VN')})`,
          phieu,
          source: 'webcam',
        });
        setLatestWebcamItem(summaryItem);
        setSessionResults((prev) => [summaryItem, ...prev]);
        if (soundEnabled) {
          playFeedbackBeep(summaryItem.status === 'success' ? 'success' : 'warning');
        }
        if (onGraded) onGraded();
      } catch (err) {
        const errItem = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          maPhieu: null,
          filename: `Cam HD (${new Date().toLocaleTimeString('vi-VN')})`,
          source: 'webcam',
          status: 'error',
          warnings: [],
          error: err.message || 'Không nhận diện được phiếu OMR.',
          phieu: null,
        };
        setLatestWebcamItem(errItem);
        setSessionResults((prev) => [errItem, ...prev]);
        if (soundEnabled) playFeedbackBeep('error');
      } finally {
        setIsCapturingWebcam(false);
      }
    },
    [examId, classId, coSbd, soundEnabled, onGraded]
  );

  useEffect(() => {
    if (isOpen && activeTab === 'webcam') {
      startCamera(selectedDeviceId);
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [isOpen, activeTab]);

  // --- XỬ LÝ HÀNG ĐỢI ẢNH PHIẾU ---
  const ingestDroppedOrSelectedFiles = (fileList) => {
    const rawFiles = Array.from(fileList || []);
    if (rawFiles.length === 0) return;

    const imgFiles = rawFiles.filter(
      (f) => f.type.startsWith('image/') || IMAGE_EXT_REGEX.test(f.name)
    );

    if (imgFiles.length === 0) {
      alert('Vui lòng chọn các tệp ảnh hợp lệ (.jpg, .png, .webp...).');
      return;
    }

    const newQueueItems = imgFiles.map((f) => ({
      id: `${f.name}_${f.size}_${Math.random().toString(36).slice(2, 7)}`,
      file: f,
      name: f.name,
      size: f.size,
    }));

    setQueuedItems((prev) => [...prev, ...newQueueItems]);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (isGradingBatch) return;
    ingestDroppedOrSelectedFiles(e.dataTransfer?.files);
  };

  const handleStartBatchGrading = async () => {
    if (!examId) {
      alert('Vui lòng chọn Đề thi trước khi chấm bài.');
      return;
    }
    if (queuedItems.length === 0) return;

    abortBatchRef.current = false;
    setIsGradingBatch(true);
    setSummaryFilter('all');

    const totalTasks = queuedItems.length;
    setProgress({ done: 0, total: totalTasks, currentName: queuedItems[0].name });

    const remainingItems = [...queuedItems];
    let processedCount = 0;

    for (const item of queuedItems) {
      if (abortBatchRef.current) break;
      setProgress({ done: processedCount, total: totalTasks, currentName: item.name });

      try {
        const phieu = await chambaiApi.uploadSheet({
          maDeThi: Number(examId),
          maLop: classId ? Number(classId) : null,
          coSbd,
          file: item.file,
        });
        const summaryItem = deriveSummaryFromPhieu({
          filename: item.name,
          phieu,
          source: 'upload',
        });
        setSessionResults((prev) => [summaryItem, ...prev]);
      } catch (err) {
        setSessionResults((prev) => [
          {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            maPhieu: null,
            filename: item.name,
            source: 'upload',
            status: 'error',
            warnings: [],
            error: err.message || 'Không đọc được ảnh phiếu.',
            phieu: null,
          },
          ...prev,
        ]);
      }

      processedCount += 1;
      remainingItems.shift();
      setQueuedItems([...remainingItems]);
      setProgress({ done: processedCount, total: totalTasks, currentName: item.name });
    }

    setIsGradingBatch(false);
    if (onGraded) onGraded();
  };

  // --- CHỤP & CHẤM TỪ WEBCAM ---
  const captureAndGradeFromWebcam = useCallback(async () => {
    if (!examId) {
      alert('Vui lòng chọn Đề thi trước khi chấm bài.');
      return;
    }
    const video = videoRef.current;
    if (!video || !cameraReady || isCapturingWebcam || video.videoWidth === 0) return;

    try {
      setIsCapturingWebcam(true);
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('Không thể chụp khung hình từ camera.');

      const timestamp = new Date().toLocaleTimeString('vi-VN').replace(/:/g, '-');
      const file = new File([blob], `webcam_${timestamp}.jpg`, { type: 'image/jpeg' });

      const phieu = await chambaiApi.uploadSheet({
        maDeThi: Number(examId),
        maLop: classId ? Number(classId) : null,
        coSbd,
        file,
      });

      const summaryItem = deriveSummaryFromPhieu({
        filename: `Camera (${new Date().toLocaleTimeString('vi-VN')})`,
        phieu,
        source: 'webcam',
      });
      setLatestWebcamItem(summaryItem);
      setSessionResults((prev) => [summaryItem, ...prev]);

      if (soundEnabled) {
        playFeedbackBeep(summaryItem.status === 'success' ? 'success' : 'warning');
      }
      if (onGraded) onGraded();
    } catch (err) {
      const errItem = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        maPhieu: null,
        filename: `Camera (${new Date().toLocaleTimeString('vi-VN')})`,
        source: 'webcam',
        status: 'error',
        warnings: [],
        error: err.message || 'Không nhận diện được phiếu OMR.',
        phieu: null,
      };
      setLatestWebcamItem(errItem);
      setSessionResults((prev) => [errItem, ...prev]);
      if (soundEnabled) playFeedbackBeep('error');
    } finally {
      setIsCapturingWebcam(false);
    }
  }, [examId, classId, coSbd, cameraReady, isCapturingWebcam, soundEnabled, onGraded]);

  // Phím tắt Spacebar để chụp nhanh trên tab Webcam
  useEffect(() => {
    if (!isOpen || activeTab !== 'webcam') return;
    const onKeyDown = (e) => {
      if (e.code !== 'Space') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      captureAndGradeFromWebcam();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeTab, captureAndGradeFromWebcam]);

  // Tự động phát hiện phiếu đứng yên trên tab Webcam (Auto-Capture)
  useEffect(() => {
    if (!isOpen || activeTab !== 'webcam' || !autoCapture || !cameraReady) {
      holdStartRef.current = null;
      setWebcamStatus('idle');
      setHoldPercent(0);
      return;
    }

    const SAMPLE_W = 80;
    const SAMPLE_H = 112;
    const HOLD_DURATION_MS = 1300;
    const STABLE_DIFF_THRESHOLD = 7.5;
    const SWAP_DIFF_THRESHOLD = 18;

    const timer = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0 || isCapturingWebcam) return;

      if (!analysisCanvasRef.current) {
        const c = document.createElement('canvas');
        c.width = SAMPLE_W;
        c.height = SAMPLE_H;
        analysisCanvasRef.current = c;
      }

      const ctx = analysisCanvasRef.current.getContext('2d', { willReadFrequently: true });
      // Lấy vùng giữa khung hình tỷ lệ 5:7
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const cropH = vh * 0.85;
      const cropW = Math.min(vw * 0.85, cropH * (5 / 7));
      const sx = (vw - cropW) / 2;
      const sy = (vh - cropH) / 2;
      ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, SAMPLE_W, SAMPLE_H);

      const frame = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
      const len = SAMPLE_W * SAMPLE_H;
      const luma = new Uint8Array(len);
      let meanLuma = 0;

      for (let i = 0; i < len; i += 1) {
        const p = i * 4;
        const y = 0.299 * frame[p] + 0.587 * frame[p + 1] + 0.114 * frame[p + 2];
        luma[i] = y;
        meanLuma += y;
      }
      meanLuma /= len;

      let diffSum = 0;
      let contrastSum = 0;
      const prev = prevFrameRef.current;
      for (let i = 0; i < len; i += 1) {
        contrastSum += Math.abs(luma[i] - meanLuma);
        if (prev) diffSum += Math.abs(luma[i] - prev[i]);
      }
      prevFrameRef.current = luma;

      if (!prev) return;

      const avgDiff = diffSum / len;
      const avgContrast = contrastSum / len;

      if (cooldownRef.current) {
        setWebcamStatus('cooldown');
        // Chỉ mở khóa chụp tiếp khi có chuyển động thay đổi phiếu rõ rệt
        if (avgDiff > SWAP_DIFF_THRESHOLD) {
          cooldownRef.current = false;
          holdStartRef.current = null;
          setHoldPercent(0);
          setWebcamStatus('idle');
        }
        return;
      }

      // Kiểm tra có trang giấy sáng + nội dung tương phản và đang giữ yên
      const hasPaperContent = meanLuma > 70 && avgContrast > 12;
      if (hasPaperContent && avgDiff < STABLE_DIFF_THRESHOLD) {
        if (!holdStartRef.current) holdStartRef.current = Date.now();
        const elapsed = Date.now() - holdStartRef.current;
        const pct = Math.min(1, elapsed / HOLD_DURATION_MS);
        setHoldPercent(pct);
        setWebcamStatus('holding');

        if (elapsed >= HOLD_DURATION_MS) {
          holdStartRef.current = null;
          cooldownRef.current = true;
          setHoldPercent(0);
          setWebcamStatus('cooldown');
          captureAndGradeFromWebcam();
        }
      } else {
        holdStartRef.current = null;
        setHoldPercent(0);
        setWebcamStatus('idle');
      }
    }, 250);

    return () => clearInterval(timer);
  }, [isOpen, activeTab, autoCapture, cameraReady, isCapturingWebcam, captureAndGradeFromWebcam]);

  // --- THỐNG KÊ TỔNG KẾT PHIÊN ---
  const summaryStats = useMemo(() => {
    const total = sessionResults.length;
    const success = sessionResults.filter((r) => r.status === 'success').length;
    const warning = sessionResults.filter((r) => r.status === 'warning').length;
    const error = sessionResults.filter((r) => r.status === 'error').length;
    return { total, success, warning, error };
  }, [sessionResults]);

  const displayedResults = useMemo(() => {
    if (summaryFilter === 'issues') {
      return sessionResults.filter((r) => r.status === 'warning' || r.status === 'error');
    }
    return sessionResults;
  }, [sessionResults, summaryFilter]);

  if (!isOpen) return null;

  const progressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-sm">
      <div className="bg-white rounded-3xl max-w-6xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh]">
        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-sm">
              {activeTab === 'webcam' ? <Camera className="w-5 h-5" /> : <Upload className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Chấm bài OMR trực tiếp trên Web
              </h3>
              <p className="text-xs text-slate-500">
                Kéo thả hàng loạt ảnh/ZIP của cả lớp hoặc giơ phiếu trước Webcam máy tính để chấm tự động
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('batch')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${activeTab === 'batch'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Tải ảnh phiếu</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('webcam');
                  if (isMobileViewport()) {
                    setIsFullscreenScanner(true);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${activeTab === 'webcam'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Quét Camera</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isGradingBatch}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60 disabled:opacity-40"
              title="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* BODY */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* THANH CẤU HÌNH KỲ THI & LỚP HỌC */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Đề thi cần chấm <span className="text-rose-500">*</span>
              </label>
              <select
                value={examId}
                disabled={isGradingBatch}
                onChange={(e) => setExamId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Chọn đề thi --</option>
                {exams.map((ex) => (
                  <option key={ex.MaDeThi} value={ex.MaDeThi}>
                    {ex.TenDeThi} ({ex.SoCau} câu)
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Lớp học (khớp SBD)
              </label>
              <select
                value={classId}
                disabled={isGradingBatch}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">-- Không chọn lớp --</option>
                {classes.map((cls) => (
                  <option key={cls.MaLop} value={cls.MaLop}>
                    Lớp {cls.TenLop}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5 flex items-center">
              <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 cursor-pointer w-full">
                <input
                  type="checkbox"
                  checked={coSbd}
                  disabled={isGradingBatch}
                  onChange={(e) => setCoSbd(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>
                  <strong className="text-slate-900">Tự động nhận diện SBD trên phiếu</strong>
                  <span className="block text-[11px] text-slate-500 mt-0.5">
                    Bật nếu HS có tô SBD (01, 02...). Tắt nếu HS chỉ ghi họ tên (sẽ báo cần chọn tên).
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* NỘI DUNG CHÍNH THEO TAB */}
          {activeTab === 'batch' ? (
            <div className="space-y-4">
              {/* Vùng kéo thả */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isGradingBatch) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`relative rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-all ${isDragging
                    ? 'border-blue-500 bg-blue-50/70 scale-[1.005]'
                    : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/20'
                  }`}
              >
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="p-3 rounded-2xl bg-blue-100 text-blue-600">
                    <Upload className="w-7 h-7" />
                  </div>
                  <div className="text-sm sm:text-base font-bold text-slate-800">
                    Kéo thả toàn bộ ảnh phiếu bài làm vào đây (chọn cùng lúc nhiều ảnh)
                  </div>
                  <p className="text-xs text-slate-500 max-w-xl">
                    Mở thư mục ảnh, bấm <strong>Ctrl + A</strong> để chọn toàn bộ ảnh bài làm của cả lớp (.jpg, .png, .webp) và thả vào đây. Hệ thống tự động căn góc, đọc SBD, Mã đề và chấm điểm lần lượt.
                  </p>

                  <label className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer shadow-2xs">
                    <ImageIcon className="w-4 h-4 text-blue-600" />
                    <span>Chọn nhiều ảnh từ máy tính</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={isGradingBatch}
                      onChange={(e) => {
                        ingestDroppedOrSelectedFiles(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Thanh hàng đợi & Progress */}
              {(queuedItems.length > 0 || isGradingBatch) && (
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-slate-800">
                        {isGradingBatch
                          ? `Đang chấm bài ${Math.min(progress.done + 1, progress.total)} / ${progress.total} (${progressPct}%)`
                          : `Hàng đợi: ${queuedItems.length} tệp sẵn sàng chấm`}
                      </div>
                      {isGradingBatch && progress.currentName && (
                        <div className="text-xs text-slate-500 truncate max-w-md mt-0.5">
                          Đang xử lý: <span className="font-mono">{progress.currentName}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {!isGradingBatch ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setQueuedItems([]);
                              setZipNotice('');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl border border-slate-200"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa hàng đợi</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleStartBatchGrading}
                            disabled={!examId || queuedItems.length === 0}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm disabled:opacity-50"
                          >
                            <Play className="w-4 h-4" />
                            <span>Bắt đầu chấm ({queuedItems.length})</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            abortBatchRef.current = true;
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl"
                        >
                          <Square className="w-3.5 h-3.5 fill-rose-600" />
                          <span>Dừng chấm</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  {(isGradingBatch || progress.total > 0) && (
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  )}

                  {/* Danh sách chip các tệp đang chờ (khi chưa chấm) */}
                  {!isGradingBatch && queuedItems.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-1">
                      {queuedItems.slice(0, 60).map((it) => (
                        <span
                          key={it.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-200"
                        >
                          <span className="truncate max-w-[170px]">{it.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setQueuedItems((prev) => prev.filter((x) => x.id !== it.id))
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                      {queuedItems.length > 60 && (
                        <span className="text-[11px] text-slate-500 self-center px-2">
                          +{queuedItems.length - 60} tệp khác...
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* TAB 2: CHẤM BẰNG CAMERA ĐIỆN THOẠI / WEBCAM */
            <div className="space-y-4">
              {/* Banner mở nhanh chế độ Toàn màn hình trên Điện thoại */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-blue-600 text-white shadow-2xs shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900">
                      Chế độ Quét Toàn màn hình dành cho Điện thoại
                    </div>
                    <div className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
                      Phóng to khung ngắm dọc 100% màn hình, hỗ trợ đèn Flash, tự động chụp liên tục và nút Camera gốc HD.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setIsFullscreenScanner(true)}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Mở Quét Toàn màn hình</span>
                  </button>
                  <label className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-300 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Cam gốc HD</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={isCapturingWebcam}
                      onChange={(e) => {
                        handleNativeCameraCapture(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Khung Camera bên trái */}
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                      <select
                        value={selectedDeviceId}
                        onChange={(e) => {
                          setSelectedDeviceId(e.target.value);
                          startCamera(e.target.value);
                        }}
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                      >
                        {cameras.length === 0 ? (
                          <option value="">Camera mặc định</option>
                        ) : (
                          cameras.map((cam, idx) => (
                            <option key={cam.deviceId || idx} value={cam.deviceId}>
                              {cam.label || `Camera ${idx + 1}`}
                            </option>
                          ))
                        )}
                      </select>
                      <button
                        type="button"
                        onClick={handleFlipCamera}
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-xl border border-slate-200"
                        title="Đổi Camera sau / trước"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {torchSupported && (
                        <button
                          type="button"
                          onClick={toggleTorch}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border ${
                            torchOn
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          {torchOn ? <Zap className="w-3.5 h-3.5" /> : <ZapOff className="w-3.5 h-3.5" />}
                          <span>Flash</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setMirrorPreview((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border ${mirrorPreview
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        title="Lật gương chỉ để dễ nhìn (ảnh gửi chấm giữ nguyên chiều)"
                      >
                        <FlipHorizontal className="w-3.5 h-3.5" />
                        <span>Lật xem</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSoundEnabled((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border ${soundEnabled
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-white text-slate-500 border-slate-200'
                          }`}
                      >
                        {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                        <span>Âm báo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsFullscreenScanner(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 text-white"
                        title="Phóng toàn màn hình"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Khung Video: Dọc 3:4 trên điện thoại, ngang 16:10 trên máy tính */}
                  <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[3/4] sm:aspect-[16/10] flex items-center justify-center border border-slate-300">
                    {cameraError ? (
                      <div className="p-6 text-center text-slate-200 space-y-3 max-w-md">
                        <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
                        <div className="text-sm font-semibold">{cameraError}</div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => startCamera(selectedDeviceId)}
                            className="px-4 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
                          >
                            Thử bật lại Camera
                          </button>
                          <label className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl cursor-pointer">
                            Dùng Cam gốc HD
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => {
                                handleNativeCameraCapture(e.target.files);
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    ) : (
                      <>
                        {!isFullscreenScanner && (
                          <video
                            ref={attachVideoRef}
                            autoPlay
                            playsInline
                            muted
                            className={`w-full h-full object-cover sm:object-contain ${mirrorPreview ? '-scale-x-100' : ''}`}
                          />
                        )}
                        {/* Khung hướng dẫn tỷ lệ phiếu OMR 5:7 */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div
                            className={`relative w-[82%] sm:w-auto sm:h-[86%] aspect-[5/7] max-h-[90%] rounded-xl border-2 transition-colors ${webcamStatus === 'holding'
                                ? 'border-emerald-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]'
                                : webcamStatus === 'cooldown'
                                  ? 'border-amber-400 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]'
                                  : 'border-white/60 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]'
                              }`}
                          >
                            <span className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-emerald-400 rounded-tl-md" />
                            <span className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-emerald-400 rounded-tr-md" />
                            <span className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-emerald-400 rounded-bl-md" />
                            <span className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-emerald-400 rounded-br-md" />
                          </div>
                        </div>

                        {/* Thanh trạng thái trên khung video */}
                        <div className="absolute bottom-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 px-3 py-1.5 rounded-full bg-slate-900/80 text-white text-[11px] font-semibold backdrop-blur-xs flex items-center justify-center gap-2 text-center">
                          {isCapturingWebcam ? (
                            <span>Đang gửi OMR chấm điểm...</span>
                          ) : autoCapture ? (
                            webcamStatus === 'holding' ? (
                              <span>Giữ yên phiếu... {Math.round(holdPercent * 100)}%</span>
                            ) : webcamStatus === 'cooldown' ? (
                              <span className="text-amber-300">
                                Đã chụp xong! Đưa phiếu mới vào để chấm tiếp
                              </span>
                            ) : (
                              <span>Tự động chụp đang bật — Đặt 4 góc đen vào khung</span>
                            )
                          ) : (
                            <span>Đặt 4 góc phiếu vào khung rồi bấm Chụp</span>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Thanh điều khiển chụp */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoCapture}
                        onChange={(e) => {
                          cooldownRef.current = false;
                          setAutoCapture(e.target.checked);
                        }}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Tự động chụp khi giữ yên phiếu 1.3 giây</span>
                    </label>

                    <div className="flex items-center gap-2">
                      {autoCapture && webcamStatus === 'cooldown' && (
                        <button
                          type="button"
                          onClick={() => {
                            cooldownRef.current = false;
                            setWebcamStatus('idle');
                          }}
                          className="px-3 py-2 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl hover:bg-amber-100"
                        >
                          Sẵn sàng phiếu tiếp
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!cameraReady || isCapturingWebcam || !examId}
                        onClick={captureAndGradeFromWebcam}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm disabled:opacity-50"
                      >
                        <Camera className="w-4 h-4" />
                        <span>{isCapturingWebcam ? 'Đang chấm...' : 'Chụp & Chấm ngay (Space)'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Kết quả quét mới nhất bên phải */}
                <div className="lg:col-span-5 flex flex-col justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Kết quả phiếu vừa quét
                    </h4>
                    {latestWebcamItem?.maPhieu && (
                      <span className="font-mono text-xs font-bold text-slate-500">
                        #{latestWebcamItem.maPhieu}
                      </span>
                    )}
                  </div>

                  {!latestWebcamItem ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-slate-400 text-xs space-y-2">
                      <Camera className="w-9 h-9 text-slate-300" />
                      <p>
                        Giơ phiếu trả lời trước Camera laptop và bấm <strong>Chụp &amp; Chấm ngay</strong> để xem điểm tức thì tại đây.
                      </p>
                    </div>
                  ) : latestWebcamItem.status === 'error' ? (
                    <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 space-y-2">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                        <span>Không đọc được ảnh phiếu</span>
                      </div>
                      <p className="text-xs">{latestWebcamItem.error}</p>
                      <p className="text-[11px] text-rose-700">
                        Mẹo: Đưa phiếu phẳng hơn, đủ ánh sáng để Camera thấy rõ viền khung đen 4 góc.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3 flex-1 flex flex-col justify-between">
                      <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
                        <div>
                          <div className="text-[11px] text-slate-300">Điểm số tự động</div>
                          <div className="text-3xl font-black mt-0.5">
                            {latestWebcamItem.phieu?.ket_qua
                              ? Number(latestWebcamItem.phieu.ket_qua.Diem).toFixed(2)
                              : '0.00'}
                            <span className="text-xs font-normal text-slate-400 ml-1">/ 10</span>
                          </div>
                        </div>
                        <div className="text-right text-xs space-y-0.5">
                          <div className="text-emerald-400 font-bold">
                            Đúng: {latestWebcamItem.phieu?.ket_qua?.SoCauDung ?? 0}
                          </div>
                          <div className="text-rose-400 font-bold">
                            Sai: {latestWebcamItem.phieu?.ket_qua?.SoCauSai ?? 0}
                          </div>
                          <div className="text-slate-400">
                            Trống: {latestWebcamItem.phieu?.ket_qua?.SoCauBoTrong ?? 0}
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Học sinh:</span>
                          <span className="font-bold text-slate-900">
                            {latestWebcamItem.phieu?.TenHocSinh || 'Chưa xác định'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Số báo danh:</span>
                          <span className="font-mono font-semibold text-slate-800">
                            {latestWebcamItem.phieu?.SoBaoDanh || 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Mã đề nhận diện:</span>
                          <span className="font-mono font-bold text-blue-700">
                            {latestWebcamItem.phieu?.SoHieuMaDe || 'Chưa rõ'}
                          </span>
                        </div>
                      </div>

                      {latestWebcamItem.warnings.length > 0 && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                          <div className="font-bold flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Cần kiểm tra lại:</span>
                          </div>
                          <ul className="list-disc pl-5 space-y-0.5">
                            {latestWebcamItem.warnings.map((w, i) => (
                              <li key={i}>{w}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {latestWebcamItem.maPhieu && (
                        <button
                          type="button"
                          onClick={() => onOpenSheetDetail?.(latestWebcamItem.maPhieu)}
                          className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <Eye className="w-4 h-4" />
                          <span>Xem ảnh &amp; Chỉnh sửa phiếu #{latestWebcamItem.maPhieu}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* BẢNG TỔNG KẾT PHIÊN CHẤM NGAY TRONG MODAL */}
          {sessionResults.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-800 mr-1">
                    Tổng kết phiên chấm:
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-200 text-slate-800">
                    Tổng: {summaryStats.total}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Thành công: {summaryStats.success}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    <AlertTriangle className="w-3.5 h-3.5" /> Cảnh báo: {summaryStats.warning}
                  </span>
                  {summaryStats.error > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                      <XCircle className="w-3.5 h-3.5" /> Lỗi: {summaryStats.error}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSummaryFilter('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border ${summaryFilter === 'all'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                  >
                    Tất cả ({summaryStats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryFilter('issues')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border ${summaryFilter === 'issues'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'
                      }`}
                  >
                    Chỉ bài cảnh báo / lỗi ({summaryStats.warning + summaryStats.error})
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">Tệp / Nguồn</th>
                      <th className="py-2.5 px-3">Học sinh / SBD</th>
                      <th className="py-2.5 px-3 text-center">Mã đề</th>
                      <th className="py-2.5 px-3 text-center">Điểm</th>
                      <th className="py-2.5 px-3">Kết quả &amp; Cảnh báo</th>
                      <th className="py-2.5 px-3 text-right">Xử lý ngay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedResults.map((row) => {
                      const imgThumb = getSheetImageUrl(row.phieu?.DuongDanAnhGoc);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2">
                              {imgThumb ? (
                                <img
                                  src={imgThumb}
                                  alt=""
                                  className="w-8 h-10 object-cover rounded border border-slate-200 shrink-0 bg-slate-100"
                                />
                              ) : (
                                <div className="w-8 h-10 rounded border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0">
                                  <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-800 truncate max-w-[170px]" title={row.filename}>
                                  {row.filename}
                                </div>
                                {row.maPhieu && (
                                  <div className="text-[11px] font-mono text-slate-400">
                                    Phiếu #{row.maPhieu}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-2 px-3">
                            {row.phieu?.TenHocSinh ? (
                              <div>
                                <div className="font-semibold text-slate-800">{row.phieu.TenHocSinh}</div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  SBD: {row.phieu.SoBaoDanh}
                                </div>
                              </div>
                            ) : (
                              <span className="text-amber-700 font-semibold">Chưa xác định</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center">
                            {row.phieu?.SoHieuMaDe ? (
                              <span className="font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                {row.phieu.SoHieuMaDe}
                              </span>
                            ) : (
                              <span className="text-rose-600 font-semibold">--</span>
                            )}
                          </td>

                          <td className="py-2 px-3 text-center">
                            {row.phieu?.ket_qua ? (
                              <span className="font-extrabold px-2 py-0.5 rounded bg-slate-900 text-white">
                                {Number(row.phieu.ket_qua.Diem).toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-slate-400">--</span>
                            )}
                          </td>

                          <td className="py-2 px-3">
                            {row.status === 'success' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                <CheckCircle2 className="w-3 h-3" /> Chấm chuẩn xác
                              </span>
                            ) : row.status === 'error' ? (
                              <span className="text-rose-700 font-semibold">{row.error}</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {row.warnings.map((w, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-medium"
                                  >
                                    <AlertTriangle className="w-3 h-3 shrink-0" /> {w}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="py-2 px-3 text-right">
                            {row.maPhieu && (
                              <button
                                type="button"
                                onClick={() => onOpenSheetDetail?.(row.maPhieu)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition-colors ${row.status === 'warning'
                                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                    : 'bg-blue-50 hover:bg-blue-100 text-blue-700'
                                  }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{row.status === 'warning' ? 'Xử lý ngay' : 'Xem'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>
            Mọi phiếu vừa chấm đều đã được lưu tự động vào Lịch sử chấm bài.
          </span>
          <button
            type="button"
            disabled={isGradingBatch}
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold disabled:opacity-50"
          >
            Hoàn tất &amp; Đóng
          </button>
        </div>
      </div>

      {/* =====================================================================
          CHẾ ĐỘ QUÉT CAMERA TOÀN MÀN HÌNH (TỐI ƯU CHO ĐIỆN THOẠI DI ĐỘNG)
         ===================================================================== */}
      {activeTab === 'webcam' && isFullscreenScanner && (
        <div className="fixed inset-0 z-[45] bg-black text-white flex flex-col select-none">
          {/* TOP HUD: Chọn nhanh Đề/Lớp + Flash + Đổi Cam + Thu nhỏ / Đóng */}
          <div className="px-3 pt-3 pb-2 bg-gradient-to-b from-black/85 via-black/55 to-transparent space-y-2 z-10">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                  Đã quét: {sessionResults.length}
                </span>
                {torchSupported && (
                  <button
                    type="button"
                    onClick={toggleTorch}
                    className={`p-2 rounded-full border transition-colors ${
                      torchOn
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/15 text-white border-white/20'
                    }`}
                    title="Bật / Tắt đèn Flash"
                  >
                    {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="p-2 rounded-full bg-white/15 border border-white/20 text-white active:scale-95"
                  title="Đổi Camera trước / sau"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className={`p-2 rounded-full border ${
                    soundEnabled
                      ? 'bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
                      : 'bg-white/10 border-white/15 text-slate-300'
                  }`}
                  title="Âm báo"
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsFullscreenScanner(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/15 border border-white/20 text-xs font-semibold text-white"
                  title="Thu nhỏ về bảng tổng kết"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Bảng điểm</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-full bg-white/15 border border-white/20 text-white"
                  title="Đóng trình quét"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Bộ chọn nhanh Đề thi & Lớp ngay trên màn hình quét */}
            <div className="grid grid-cols-12 gap-1.5">
              <select
                value={examId}
                onChange={(e) => setExamId(e.target.value)}
                className={`col-span-7 px-2.5 py-1.5 rounded-xl text-xs font-semibold border backdrop-blur-md truncate ${
                  !examId
                    ? 'bg-amber-500/30 border-amber-300 text-amber-100'
                    : 'bg-white/15 border-white/20 text-white'
                }`}
              >
                <option value="" className="text-slate-900">
                  ⚠️ Chọn đề thi cần chấm...
                </option>
                {exams.map((ex) => (
                  <option key={ex.MaDeThi} value={ex.MaDeThi} className="text-slate-900">
                    {ex.TenDeThi} ({ex.SoCau} câu)
                  </option>
                ))}
              </select>

              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="col-span-5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white/15 border border-white/20 text-white backdrop-blur-md truncate"
              >
                <option value="" className="text-slate-900">
                  Tất cả lớp
                </option>
                {classes.map((cls) => (
                  <option key={cls.MaLop} value={cls.MaLop} className="text-slate-900">
                    Lớp {cls.TenLop}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* VIEWPORT CAMERA DỌC TOÀN MÀN HÌNH */}
          <div className="flex-1 relative overflow-hidden flex items-center justify-center">
            {cameraError ? (
              <div className="p-6 text-center space-y-4 max-w-sm">
                <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
                <p className="text-sm text-slate-200 leading-relaxed">{cameraError}</p>
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => startCamera(selectedDeviceId)}
                    className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold"
                  >
                    Thử kết nối lại Camera
                  </button>
                  <label className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold cursor-pointer inline-flex items-center justify-center gap-2">
                    <Camera className="w-4 h-4" />
                    <span>Chụp bằng Camera gốc điện thoại (HD)</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => {
                        handleNativeCameraCapture(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <>
                <video
                  ref={attachVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`absolute inset-0 w-full h-full object-cover ${mirrorPreview ? '-scale-x-100' : ''}`}
                />

                {/* Khung căn 4 góc tờ A4 rộng tối đa cho điện thoại */}
                <div className="pointer-events-none relative z-10 w-[88vw] max-w-[440px] max-h-[90%] aspect-[5/7] rounded-2xl border-2 border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] flex flex-col justify-between">
                  <span className="absolute -top-1 -left-1 w-7 h-7 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
                  <span className="absolute -top-1 -right-1 w-7 h-7 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
                  <span className="absolute -bottom-1 -left-1 w-7 h-7 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
                  <span className="absolute -bottom-1 -right-1 w-7 h-7 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />

                  {/* Thanh tiến trình Auto-Capture ngay cạnh trên khung */}
                  {autoCapture && webcamStatus === 'holding' && (
                    <div className="m-3 h-2 rounded-full bg-black/50 overflow-hidden border border-white/20">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-100"
                        style={{ width: `${Math.round(holdPercent * 100)}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Chỉ dẫn ngắn gọn */}
                <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-[11px] font-semibold text-slate-100 whitespace-nowrap border border-white/15">
                  {!examId ? (
                    <span className="text-amber-300">Hãy chọn Đề thi ở thanh trên trước khi chụp</span>
                  ) : isCapturingWebcam ? (
                    <span className="text-sky-300">Đang nhận diện OMR &amp; chấm điểm...</span>
                  ) : autoCapture ? (
                    webcamStatus === 'holding' ? (
                      <span className="text-emerald-300">
                        Giữ yên phiếu... {Math.round(holdPercent * 100)}%
                      </span>
                    ) : webcamStatus === 'cooldown' ? (
                      <span className="text-amber-300">Đã chấm xong! Đưa phiếu tiếp theo vào</span>
                    ) : (
                      <span>Tự động chụp: Đặt vừa 4 góc đen vào khung</span>
                    )
                  ) : (
                    <span>Căn 4 góc đen của phiếu vào khung rồi bấm nút Chụp</span>
                  )}
                </div>

                {/* THẺ KẾT QUẢ NỔI TỨC THÌ NGAY TRÊN MÀN HÌNH QUÉT */}
                {latestWebcamItem && (
                  <div className="absolute bottom-3 inset-x-3 z-20 rounded-2xl bg-slate-900/92 backdrop-blur-md border border-white/20 p-3 shadow-2xl">
                    {latestWebcamItem.status === 'error' ? (
                      <div className="flex items-start justify-between gap-2 text-rose-300 text-xs">
                        <div className="flex items-start gap-2">
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold text-white">Không đọc được phiếu vừa chụp</div>
                            <div className="text-[11px] text-rose-200 mt-0.5">
                              {latestWebcamItem.error} — Hãy giữ phẳng phiếu và đủ sáng 4 góc đen.
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setLatestWebcamItem(null)}
                          className="p-1 text-slate-400 hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-lg leading-none shrink-0">
                            {latestWebcamItem.phieu?.ket_qua
                              ? Number(latestWebcamItem.phieu.ket_qua.Diem).toFixed(2)
                              : '0.00'}
                          </div>
                          <div className="min-w-0 text-xs">
                            <div className="font-bold text-white truncate">
                              {latestWebcamItem.phieu?.TenHocSinh || 'Chưa khớp tên HS'}{' '}
                              <span className="font-mono text-slate-300 font-normal">
                                ({latestWebcamItem.phieu?.SoBaoDanh || 'Không SBD'})
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-300 flex items-center gap-2 mt-0.5">
                              <span>Mã đề: <strong className="text-sky-300">{latestWebcamItem.phieu?.SoHieuMaDe || '?'}</strong></span>
                              <span className="text-emerald-300">Đúng {latestWebcamItem.phieu?.ket_qua?.SoCauDung ?? 0}</span>
                              <span className="text-rose-300">Sai {latestWebcamItem.phieu?.ket_qua?.SoCauSai ?? 0}</span>
                            </div>
                            {latestWebcamItem.warnings.length > 0 && (
                              <div className="text-[11px] text-amber-300 truncate mt-0.5">
                                ⚠️ {latestWebcamItem.warnings[0]}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {latestWebcamItem.maPhieu && (
                            <button
                              type="button"
                              onClick={() => onOpenSheetDetail?.(latestWebcamItem.maPhieu)}
                              className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
                            >
                              Xem / Sửa
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setLatestWebcamItem(null)}
                            className="p-1.5 text-slate-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* BOTTOM THUMB CONTROLS: Tự động chụp | Nút Chụp tròn lớn | Cam gốc HD */}
          <div className="px-4 py-4 bg-black/95 border-t border-white/10 flex items-center justify-between gap-3 z-10">
            <button
              type="button"
              onClick={() => {
                cooldownRef.current = false;
                setAutoCapture((v) => !v);
              }}
              className={`flex-1 py-2.5 px-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-colors ${
                autoCapture
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-white/10 border-white/15 text-slate-300'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{autoCapture ? 'Tự chụp: BẬT' : 'Tự chụp: TẮT'}</span>
            </button>

            {/* Nút Shutter tròn lớn chuẩn Camera điện thoại */}
            <button
              type="button"
              disabled={!cameraReady || isCapturingWebcam || !examId}
              onClick={captureAndGradeFromWebcam}
              aria-label="Chụp và chấm ngay"
              className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center p-1 active:scale-95 transition-transform disabled:opacity-40 shrink-0"
            >
              <span
                className={`w-full h-full rounded-full flex items-center justify-center ${
                  isCapturingWebcam ? 'bg-amber-400 animate-pulse' : 'bg-white'
                }`}
              >
                <Camera className="w-6 h-6 text-slate-900" />
              </span>
            </button>

            <label className="flex-1 py-2.5 px-3 rounded-2xl text-xs font-bold bg-white/10 border border-white/15 text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95">
              <Smartphone className="w-4 h-4 text-sky-300 shrink-0" />
              <span>Cam gốc HD</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={isCapturingWebcam}
                onChange={(e) => {
                  handleNativeCameraCapture(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};

