@cdkId("IsIn")
permit (principal is Main::User in Main::Role::"RoleA", action in [Main::Action::"b", Main::Action::"a"], resource is Main::Item in Main::Folder::"f1");

@cdkId("Eq")
forbid (principal == Main::User::"bob", action == Main::Action::"a", resource == Main::Item::"x");
