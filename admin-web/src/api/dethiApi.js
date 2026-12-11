import axiosClient from './axiosClient';

const triggerBlobDownload = (blobData, fallbackFilename) => {
  const blob = blobData instanceof Blob ? blobData : new Blob([blobData]);
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fallbackFilename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const dethiApi = {
  // Danh sách đề thi (GV xem đề của mình, Admin xem toàn bộ)
  getExams: () => axiosClient.get('/dethi/'),

  // Chi tiết đề thi kèm các mã đề đã sinh
  getExamDetail: (maDeThi) => axiosClient.get(`/dethi/${maDeThi}`),

  // Danh sách câu hỏi gốc của đề thi
  getExamQuestions: (maDeThi) => axiosClient.get(`/dethi/${maDeThi}/cau-hoi`),

  // Tạo đề thi mới từ danh sách câu hỏi ngân hàng (GV-10)
  createExam: (payload) => axiosClient.post('/dethi/', payload),

  // Tải file Excel mẫu nhập đề thi (GV-10)
  downloadTemplateExamExcel: async () => {
    const data = await axiosClient.get('/dethi/template-import-excel', {
      responseType: 'blob',
    });
    triggerBlobDownload(data, 'Mau_Nhap_De_Thi.xlsx');
  },

  // Tải file Word (.docx) mẫu nhập đề thi (GV-10)
  downloadTemplateExamWord: async () => {
    const data = await axiosClient.get('/dethi/template-import-word', {
      responseType: 'blob',
    });
    triggerBlobDownload(data, 'Mau_Nhap_De_Thi.docx');
  },

  // Bóc tách file .xlsx hoặc .txt thành danh sách câu hỏi xem trước
  parseExamFile: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return axiosClient.post('/dethi/parse-file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Lưu đề thi mới kèm các câu hỏi & đáp án mới nhập trực tiếp
  importExamInline: (payload) => axiosClient.post('/dethi/import-inline', payload),

  // Sinh N mã đề hoán vị bằng Fisher-Yates 2 tầng (GV-11)
  generateMaDe: (maDeThi, payload) => axiosClient.post(`/dethi/${maDeThi}/sinh-ma-de`, payload),

  // Xóa một mã đề đã sinh
  deleteMaDe: (maDeThi, maMaDe) => axiosClient.delete(`/dethi/${maDeThi}/ma-de/${maMaDe}`),

  // Xem ma trận đáp án đúng của tất cả mã đề
  getAnswerMatrix: (maDeThi) => axiosClient.get(`/dethi/${maDeThi}/ma-tran-dap-an`),

  // Xuất file Excel ma trận đáp án
  exportMatrixExcel: async (maDeThi, examName = '') => {
    const data = await axiosClient.get(`/dethi/${maDeThi}/export-matrix-excel`, {
      responseType: 'blob',
    });
    const safeName = examName
      ? `MaTranDapAn_${examName.replace(/[^a-zA-Z0-9À-ỹ_-]+/g, '_')}.xlsx`
      : `MaTranDapAn_De${maDeThi}.xlsx`;
    triggerBlobDownload(data, safeName);
  },

  // Xem trước nội dung đề thi đã trộn của 1 mã đề (để in PDF)
  getMaDePaperPreview: (maDeThi, maMaDe) =>
    axiosClient.get(`/dethi/${maDeThi}/ma-de/${maMaDe}/paper-preview`),

  // Tải file Word (.docx) của 1 mã đề để in
  exportMaDeDocx: async (maDeThi, maMaDe, soHieuMaDe = '', withAnswers = false) => {
    const data = await axiosClient.get(`/dethi/${maDeThi}/ma-de/${maMaDe}/export-docx`, {
      params: { with_answers: withAnswers },
      responseType: 'blob',
    });
    const code = soHieuMaDe || maMaDe;
    const suffix = withAnswers ? '_DapAn' : '';
    triggerBlobDownload(data, `De_${maDeThi}_MaDe_${code}${suffix}.docx`);
  },

  // Tải trọn bộ tất cả mã đề (.zip gồm các file .docx)
  exportAllMaDeZip: async (maDeThi, withAnswers = false) => {
    const data = await axiosClient.get(`/dethi/${maDeThi}/export-all-docx`, {
      params: { with_answers: withAnswers },
      responseType: 'blob',
    });
    triggerBlobDownload(data, `BoDeThi_${maDeThi}_TatCaMaDe.zip`);
  },

  // Xóa đề thi
  deleteExam: (maDeThi) => axiosClient.delete(`/dethi/${maDeThi}`),
};

