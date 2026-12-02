      if (typeof window.submitNewJobFromModal !== 'function') {
        window.submitNewJobFromModal = function() {
          const title = document.getElementById('jobModalTitle') ? document.getElementById('jobModalTitle').value.trim() : '';
          if (!title) {
            alert('Vui lòng nhập tên vị trí công việc tuyển dụng!');
            return;
          }
          alert('Tin tuyển dụng "' + title + '" đã được đăng thành công!');
          closeJobModal();
        };
      }
