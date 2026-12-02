export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      admin_config: {
        Row: {
          admin_email: string;
          admin_user_id: string;
          created_at: string;
          display_name: string;
          id: boolean;
          updated_at: string;
        };
        Insert: {
          admin_email: string;
          admin_user_id: string;
          created_at?: string;
          display_name?: string;
          id?: boolean;
          updated_at?: string;
        };
        Update: {
          admin_email?: string;
          admin_user_id?: string;
          created_at?: string;
          display_name?: string;
          id?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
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
          barcode: string | null;
          created_at: string;
          created_by: string | null;
          ghi_chu: string | null;
          id: string;
          ma_so_sach: string | null;
          ngay_vao_so: string;
          so_luong_kho: string | null;
          so_luong_trang: number | null;
          stt: number;
          tac_gia: string;
          ten_sach: string;
          tien: number | null;
          updated_at: string;
          vi_tri: string | null;
          xuat_ban_nam: number | null;
          xuat_ban_noi: string | null;
        };
        Insert: {
          barcode?: string | null;
          created_at?: string;
          created_by?: string | null;
          ghi_chu?: string | null;
          id?: string;
          ma_so_sach?: string | null;
          ngay_vao_so?: string;
          so_luong_kho?: string | null;
          so_luong_trang?: number | null;
          stt: number;
          tac_gia?: string;
          ten_sach: string;
          tien?: number | null;
          updated_at?: string;
          vi_tri?: string | null;
          xuat_ban_nam?: number | null;
          xuat_ban_noi?: string | null;
        };
        Update: {
          barcode?: string | null;
          created_at?: string;
          created_by?: string | null;
          ghi_chu?: string | null;
          id?: string;
          ma_so_sach?: string | null;
          ngay_vao_so?: string;
          so_luong_kho?: string | null;
          so_luong_trang?: number | null;
          stt?: number;
          tac_gia?: string;
          ten_sach?: string;
          tien?: number | null;
          updated_at?: string;
          vi_tri?: string | null;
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
      don_vi: {
        Row: {
          created_at: string;
          id: string;
          ten: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          ten: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          ten?: string;
          updated_at?: string;
        };
        Relationships: [];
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
          ma_so_sach: string | null;
          ma_the: string | null;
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
          ma_so_sach?: string | null;
          ma_the?: string | null;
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
          ma_so_sach?: string | null;
          ma_the?: string | null;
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
          id: string;
          kich_hoat_tu_dong: boolean | null;
          nam: number;
          storage_path: string | null;
          thang: number;
          tieu_de: string;
          tuan: number;
          updated_at: string;
        };
        Insert: {
          cloudinary_public_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_name?: string | null;
          file_url: string;
          ghi_chu?: string | null;
          gio_phat?: string | null;
          id?: string;
          kich_hoat_tu_dong?: boolean | null;
          nam: number;
          storage_path?: string | null;
          thang: number;
          tieu_de: string;
          tuan: number;
          updated_at?: string;
        };
        Update: {
          cloudinary_public_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_name?: string | null;
          file_url?: string;
          ghi_chu?: string | null;
          gio_phat?: string | null;
          id?: string;
          kich_hoat_tu_dong?: boolean | null;
          nam?: number;
          storage_path?: string | null;
          thang?: number;
          tieu_de?: string;
          tuan?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      thuyet_minh_videos: {
        Row: {
          created_at: string;
          created_by: string | null;
          file_name: string;
          file_size: number;
          id: string;
          mime_type: string;
          mo_ta: string;
          storage_path: string;
          tieu_de: string;
          updated_at: string;
          video_url: string | null;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          file_name: string;
          file_size?: number;
          id?: string;
          mime_type?: string;
          mo_ta?: string;
          storage_path: string;
          tieu_de: string;
          updated_at?: string;
          video_url?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          file_name?: string;
          file_size?: number;
          id?: string;
          mime_type?: string;
          mo_ta?: string;
          storage_path?: string;
          tieu_de?: string;
          updated_at?: string;
          video_url?: string | null;
        };
        Relationships: [];
      };
      vat_tu: {
        Row: {
          created_at: string;
          created_by: string | null;
          danh_sach_cap_phat: Json | null;
          don_vi_nhan: string | null;
          ghi_chu: string | null;
          id: string;
          lich_su_cap_phat: Json | null;
          nam_nhan: number | null;
          nien_han: number | null;
          so_luong: number;
          so_the_tai_san: string | null;
          stt: number;
          ten_vat_tu: string;
          tinh_trang: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          danh_sach_cap_phat?: Json | null;
          don_vi_nhan?: string | null;
          ghi_chu?: string | null;
          id?: string;
          lich_su_cap_phat?: Json | null;
          nam_nhan?: number | null;
          nien_han?: number | null;
          so_luong?: number;
          so_the_tai_san?: string | null;
          stt: number;
          ten_vat_tu: string;
          tinh_trang?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          danh_sach_cap_phat?: Json | null;
          don_vi_nhan?: string | null;
          ghi_chu?: string | null;
          id?: string;
          lich_su_cap_phat?: Json | null;
          nam_nhan?: number | null;
          nien_han?: number | null;
          so_luong?: number;
          so_the_tai_san?: string | null;
          stt?: number;
          ten_vat_tu?: string;
          tinh_trang?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      vi_tri: {
        Row: {
          created_at: string;
          ghi_chu: string | null;
          id: string;
          ten: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          ghi_chu?: string | null;
          id?: string;
          ten: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ghi_chu?: string | null;
          id?: string;
          ten?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_initial_admin: {
        Args: { p_display_name?: string };
        Returns: Database["public"]["Tables"]["admin_config"]["Row"];
      };
      has_admin_configured: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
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
