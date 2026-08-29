// const MediaBlobUrl = "https://api.skillgap.co/api/media";

export class Media {
  private static processCloudinaryUrl(url: string | null | undefined, transformation: string) {
    if (!url) return "";
    if (!url.includes("cloudinary.com")) return url;

    // Cloudinary URL format: https://res.cloudinary.com/<cloud_name>/image/upload/<version>/<public_id>
    // Transformations go after /upload/
    const uploadIndex = url.indexOf("/upload/");
    if (uploadIndex === -1) return url;

    const prefix = url.substring(0, uploadIndex + 8);
    const suffix = url.substring(uploadIndex + 8);
    return `${prefix}${transformation}/${suffix}`;
  }

  static GetProfileImageUris = (url: string | null | undefined) => {
    return {
      original: url || "",
      small: this.processCloudinaryUrl(url, "w_150,h_150,c_fill,g_face"),
      medium: this.processCloudinaryUrl(url, "w_300,h_300,c_fill,g_face"),
      large: this.processCloudinaryUrl(url, "w_600,h_600,c_fill,g_face"),
    };
  };

  static GetCoverImageUris = (url: string | null | undefined) => {
    return {
      original: url || "",
      small: this.processCloudinaryUrl(url, "w_400,h_200,c_fill"),
      medium: this.processCloudinaryUrl(url, "w_800,h_400,c_fill"),
      large: this.processCloudinaryUrl(url, "w_1200,h_600,c_fill"),
    };
  };

  static GetCategoryImageUris = (url: string | null | undefined) => {
    return {
      original: url || "",
      small: this.processCloudinaryUrl(url, "w_100,h_100,c_fill"),
      medium: this.processCloudinaryUrl(url, "w_200,h_200,c_fill"),
      large: this.processCloudinaryUrl(url, "w_400,h_400,c_fill"),
    };
  };
}
