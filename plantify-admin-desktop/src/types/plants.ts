export interface Plant {
  _id: string;
  name: string;
  urduName: string;
  scientificName?: string;
  family?: string;
  localNames: string[];

  category: string;
  description: string;

  images: string[];
  tags: string[];

  isSellable: boolean;
  price?: number; // missing when not for sale
  stock?: number; // quantity, only if the API sends it
  stockStatus: "in_stock" | "low_stock" | "out_of_stock";

  care: {
    difficulty: "easy" | "medium" | "hard";
    placement: string;

    sunlight: {
      level: string;
      note: string;
    };

    water: {
      intervalDays: {
        min: number;
        max: number;
      };
      overwateringRisk: string;
      note: string;
    };

    soil: string;

    temperature: {
      minC: number;
      maxC: number;
    };

    humidity: string;

    fertilizer: {
      intervalDays: number;
      note: string;
    };

    toxicToPets: boolean;
    bestSeason: string[];
  };

  careRoutine: {
    task: string;
    frequencyDays: number;
    season: string;
    note?: string;
  }[];

  commonConditions: {
    condition: string;
    notes?: string;
  }[];

  mlClasses: {
    label: string;
    condition: string | null;
  }[];

  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}