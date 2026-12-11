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

export const thongkeApi = {
  getExams: () => {
    return axiosClient.get('/dethi/');
  },

  getClasses: () => {
    return axiosClient.get('/lophoc/');
  },

  getSubjects: () => {
    return axiosClient.get('/danhmuc/', { params: { loai: 'MON_HOC' } });
  },

  getAcademicYears: () => {
    return axiosClient.get('/danhmuc/', { params: { loai: 'NAM_HOC' } });
  },

  getClassStats: (examId, classId = null) => {
    return axiosClient.get(`/thongke/dethi/${examId}/lop`, {
      params: classId ? { ma_lop: classId } : {},
    });
  },

  getQuestionStats: (examId) => {
    return axiosClient.get(`/thongke/dethi/${examId}/cau-hoi`);
  },

  exportExcel: async (examId, classId = null) => {
    const data = await axiosClient.get(`/thongke/dethi/${examId}/export/excel`, {
      params: classId ? { ma_lop: classId } : {},
      responseType: 'blob',
    });
    const suffix = classId ? `_Lop_${classId}` : '';
    triggerBlobDownload(data, `Bang_Diem_De_${examId}${suffix}.xlsx`);
  },

  exportCsv: async (examId, classId = null) => {
    const data = await axiosClient.get(`/thongke/dethi/${examId}/export/csv`, {
      params: classId ? { ma_lop: classId } : {},
      responseType: 'blob',
    });
    const suffix = classId ? `_Lop_${classId}` : '';
    triggerBlobDownload(data, `Bang_Diem_De_${examId}${suffix}.csv`);
  },
};

