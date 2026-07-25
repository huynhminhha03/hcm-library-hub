export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      bao: {
        Row: {
          created_at: string;
          id: string;
          stt: number;
          ten_bao: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          stt: number;
          ten_bao: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          stt?: number;
          ten_bao?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      books: {
        Row: {
          created_at: string;
          created_by: string | null;
          ghi_chu: string | null;
          id: string;
          ngay_vao_so: string;
          so_luong_kho: string | null;
          so_luong_trang: number | null;
          stt: number;
          tac_gia: string;
          ten_sach: string;
          tien: number | null;
          updated_at: string;
          xuat_ban_nam: number | null;
          xuat_ban_noi: string | null;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ghi_chu?: string | null;
          id?: string;
          ngay_vao_so?: string;
          so_luong_kho?: string | null;
          so_luong_trang?: number | null;
          stt: number;
          tac_gia?: string;
          ten_sach: string;
          tien?: number | null;
          updated_at?: string;
          xuat_ban_nam?: number | null;
          xuat_ban_noi?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ghi_chu?: string | null;
          id?: string;
          ngay_vao_so?: string;
          so_luong_kho?: string | null;
          so_luong_trang?: number | null;
          stt?: number;
          tac_gia?: string;
          ten_sach?: string;
          tien?: number | null;
          updated_at?: string;
          xuat_ban_nam?: number | null;
          xuat_ban_noi?: string | null;
        };
        Relationships: [];
      };
      cap_phat_bao: {
        Row: {
          bao_id: string | null;
          created_at: string;
          don_vi: string;
          id: string;
          ngay_dang_ky: string;
          ten_bao: string;
          updated_at: string;
        };
        Insert: {
          bao_id?: string | null;
          created_at?: string;
          don_vi: string;
          id?: string;
          ngay_dang_ky?: string;
          ten_bao: string;
          updated_at?: string;
        };
        Update: {
          bao_id?: string | null;
          created_at?: string;
          don_vi?: string;
          id?: string;
          ngay_dang_ky?: string;
          ten_bao?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cap_phat_bao_bao_id_fkey";
            columns: ["bao_id"];
            isOneToOne: false;
            referencedRelation: "bao";
            referencedColumns: ["id"];
          },
        ];
      };
      hoat_dong: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          ket_qua: string | null;
          noi_dung: string;
          quan_so: number | null;
          stt: number;
          thoi_gian: string;
          thoi_gian_ket_thuc: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          ket_qua?: string | null;
          noi_dung: string;
          quan_so?: number | null;
          stt: number;
          thoi_gian?: string;
          thoi_gian_ket_thuc?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          ket_qua?: string | null;
          noi_dung?: string;
          quan_so?: number | null;
          stt?: number;
          thoi_gian?: string;
          thoi_gian_ket_thuc?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      muon_tra: {
        Row: {
          created_at: string;
          created_by: string | null;
          ghi_chu: string | null;
          ho_ten: string;
          id: string;
          ky_ten: string | null;
          stt: number;
          ten_sach: string;
          thoi_gian_muon: string | null;
          thoi_gian_tra: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ghi_chu?: string | null;
          ho_ten: string;
          id?: string;
          ky_ten?: string | null;
          stt: number;
          ten_sach: string;
          thoi_gian_muon?: string | null;
          thoi_gian_tra?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ghi_chu?: string | null;
          ho_ten?: string;
          id?: string;
          ky_ten?: string | null;
          stt?: number;
          ten_sach?: string;
          thoi_gian_muon?: string | null;
          thoi_gian_tra?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      phat_thanh: {
        Row: {
          cloudinary_public_id: string | null;
          created_at: string;
          created_by: string | null;
          file_name: string | null;
          file_url: string;
          ghi_chu: string | null;
          gio_phat: string | null;
          kich_hoat_tu_dong: boolean | null;
          id: string;
          nam: number;
          thang: number;
          tieu_de: string;
          tuan: number;
        };
        Insert: {
          cloudinary_public_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_name?: string | null;
          file_url: string;
          ghi_chu?: string | null;
          gio_phat?: string | null;
          kich_hoat_tu_dong?: boolean | null;
          id?: string;
          nam: number;
          thang: number;
          tieu_de: string;
          tuan: number;
        };
        Update: {
          cloudinary_public_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_name?: string | null;
          file_url?: string;
          ghi_chu?: string | null;
          gio_phat?: string | null;
          kich_hoat_tu_dong?: boolean | null;
          id?: string;
          nam?: number;
          thang?: number;
          tieu_de?: string;
          tuan?: number;
        };
        Relationships: [];
      };
      vat_tu: {
        Row: {
          created_at: string;
          created_by: string | null;
          ghi_chu: string | null;
          id: string;
          nam_nhan: number | null;
          nien_han: number | null;
          so_luong: number;
          stt: number;
          ten_vat_tu: string;
          tinh_trang: number;
          don_vi_nhan: string | null;
          danh_sach_cap_phat: any | null;
          lich_su_cap_phat: any | null;
          so_the_tai_san: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ghi_chu?: string | null;
          id?: string;
          nam_nhan?: number | null;
          nien_han?: number | null;
          so_luong?: number;
          stt: number;
          ten_vat_tu: string;
          tinh_trang?: number;
          don_vi_nhan?: string | null;
          danh_sach_cap_phat?: any | null;
          lich_su_cap_phat?: any | null;
          so_the_tai_san?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ghi_chu?: string | null;
          id?: string;
          nam_nhan?: number | null;
          nien_han?: number | null;
          so_luong?: number;
          stt?: number;
          ten_vat_tu?: string;
          tinh_trang?: number;
          don_vi_nhan?: string | null;
          danh_sach_cap_phat?: any | null;
          lich_su_cap_phat?: any | null;
          so_the_tai_san?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
