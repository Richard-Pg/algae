/** Openly licensed photos visitors can try without having an image of their own. */
export interface Sample {
  id: string;
  label: string;
  photo: number;
  creator: string;
  license: string;
  sourceUrl: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "chains",
    label: "Beaded chains",
    photo: 654470799,
    creator: "David Bird",
    license: "CC0",
    sourceUrl: "https://www.inaturalist.org/observations/358747771",
  },
  {
    id: "disc",
    label: "Notched disc",
    photo: 610002862,
    creator: "Thomas Gyselinck",
    license: "CC BY 4.0",
    sourceUrl: "https://www.inaturalist.org/observations/335751751",
  },
  {
    id: "sphere",
    label: "Hollow sphere",
    photo: 679875002,
    creator: "David Bird",
    license: "CC0",
    sourceUrl: "https://www.inaturalist.org/observations/372083673",
  },
];

export const samplePhotoUrl = (sample: Sample, size: "medium" | "large") =>
  `https://inaturalist-open-data.s3.amazonaws.com/photos/${sample.photo}/${size}.jpg`;
