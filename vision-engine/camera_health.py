import cv2
import numpy as np

class CameraHealthMonitor:
    def __init__(self):
        self.prev_gray = None
        self.frozen_counter = 0

    def evaluate(self, frame):
        if frame is None:
            return {"status": "OFFLINE", "brightness": 0.0, "blur": 0.0}

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        brightness = float(np.mean(gray))
        blur_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

        if self.prev_gray is not None:
            diff = np.mean(cv2.absdiff(gray, self.prev_gray))
            if diff < 0.8:
                self.frozen_counter += 1
            else:
                self.frozen_counter = 0
        self.prev_gray = gray

        if self.frozen_counter >= 15:
            return {"status": "FROZEN", "brightness": brightness, "blur": blur_var}

        if brightness > 225 or brightness < 25:
            return {"status": "GLARE", "brightness": brightness, "blur": blur_var}

        if blur_var < 35.0:
            return {"status": "FOG", "brightness": brightness, "blur": blur_var}

        return {"status": "NORMAL", "brightness": brightness, "blur": blur_var}
